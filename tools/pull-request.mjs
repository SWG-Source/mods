// Read only the official public repository and the PR's public fork. The
// trusted publisher validates the live baseline and compiles all rows together.
import { createHash } from 'node:crypto';

const OFFICIAL = 'SWG-Source/mods';
const BRANCH = 'outpost-registry';
const commit = value => typeof value === 'string' && /^[a-f0-9]{40}$/.test(value);
const fail = message => { throw new Error(message); };
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

function repository(ref, validateSource) {
  const repo = ref?.repo;
  if (repo?.private !== false || !Number.isSafeInteger(repo.id) || !Number.isSafeInteger(repo.owner?.id) ||
      !commit(ref.sha)) fail('Both sides of the pull request must be available as public GitHub commits.');
  validateSource(repo.full_name, 'outpost/registry.json');
  if (repo.full_name.split('/')[0] !== repo.owner.login) fail('Check the repository owner before reviewing.');
  return {
    repository: repo.full_name, repositoryId: repo.id, owner: repo.owner.login,
    ownerId: repo.owner.id, revision: ref.sha
  };
}

export async function readPullRequest(number, baseline, schema, readPublic, describe) {
  if (!Number.isSafeInteger(number) || number < 1) fail('Supply a positive pull request number.');
  const { json, files, model } = schema;
  const api = async (repo, path) => json(await readPublic('https://api.github.com/repos/' + repo + '/' + path,
    'GitHub review data for ' + repo));
  const pull = 'pulls/' + number;
  const raw = (ref, path, limit) => readPublic(
    'https://raw.githubusercontent.com/' + ref.repository + '/' + ref.revision + '/' + path,
    path + ' at ' + ref.revision, undefined, limit);

  async function snapshot() {
    const pr = await api(OFFICIAL, pull);
    if (pr.number !== number || pr.state !== 'open' || pr.merged !== false ||
        pr.base?.repo?.full_name !== OFFICIAL || pr.base.ref !== BRANCH)
      fail('Choose an open pull request against SWG-Source/mods on outpost-registry.');
    if (!Number.isInteger(pr.changed_files) || pr.changed_files < 1 || pr.changed_files > 256)
      fail('Review a pull request with 1 to 256 new submission records.');
    if (!Number.isSafeInteger(pr.user?.id) || !pr.user.login) fail('Confirm the submitter on GitHub.');
    return {
      number, url: 'https://github.com/' + OFFICIAL + '/pull/' + number,
      submitter: { login: pr.user.login, id: pr.user.id },
      base: { ...repository(pr.base, files.validateSource), branch: BRANCH },
      head: repository(pr.head, files.validateSource), count: pr.changed_files
    };
  }

  // Compare the approved objects at the precise PR base with the ones that
  // passed live verification. Never load tools or a public key from this PR.
  const request = await snapshot();
  const { base, head, count } = request;
  for (const key of ['catalog', 'files']) {
    const pinned = json(await raw(base, 'outpost/v1/' + key + '.json'));
    if (model.stable(pinned) !== model.stable(baseline[key]))
      fail('The pull request base differs from the verified live registry. Refresh the trusted checkout and review again.');
  }

  // The PR file list follows the branch. Match every blob against the immutable
  // head tree and check the base for collisions, then read the PR again at exit.
  const changes = new Map();
  for (let page = 1; page <= Math.ceil(count / 100); page++) {
    const batch = await api(OFFICIAL, pull + '/files?per_page=100&page=' + page);
    if (!Array.isArray(batch) || batch.length !== Math.min(100, count - changes.size))
      fail('The pull request file list changed or was incomplete. Review the current revision again.');
    for (const { filename, status, sha } of batch) {
      if (status !== 'added' || !commit(sha) || typeof filename !== 'string' ||
          !/^submissions\/(?:project|collection)-[a-z][a-z0-9-]*-[0-9.]+\.json$/.test(filename) ||
          changes.has(filename))
        fail('Include only new submissions/KIND-ID-VERSION.json records. Review other changes separately.');
      files.validateSource(head.repository, filename);
      changes.set(filename, sha);
    }
  }

  async function records(ref) {
    const revision = await api(ref.repository, 'git/commits/' + ref.revision);
    if (revision.sha !== ref.revision) fail('The GitHub commit changed during review.');
    async function tree(sha) {
      if (!commit(sha)) fail('Missing the Git tree for the pinned commit.');
      const result = await api(ref.repository, 'git/trees/' + sha);
      if (result.sha !== sha || result.truncated !== false || !Array.isArray(result.tree))
        fail('GitHub returned an incomplete directory. Check the pinned tree manually.');
      return new Map(result.tree.map(entry => [entry.path, entry]));
    }
    const directory = (await tree(revision.tree?.sha)).get('submissions');
    if (directory?.type !== 'tree' || directory.mode !== '040000')
      fail('Expected the submissions directory in both pinned commits.');
    return tree(directory.sha);
  }

  const before = await records(base);
  const after = await records(head);
  const proposals = new Map();
  for (const [path, blob] of changes) {
    const name = path.slice('submissions/'.length);
    const entry = after.get(name);
    if (before.has(name) || entry?.type !== 'blob' || entry.mode !== '100644' || entry.sha !== blob ||
        !Number.isSafeInteger(entry.size) || entry.size < 1 || entry.size > 16384)
      fail('Use a new regular JSON record of at most 16 KiB at ' + path + '. Check for a changed head or name collision.');
    const bytes = await raw(head, path, entry.size);
    if (bytes.length !== entry.size) fail('GitHub returned incomplete bytes for ' + path + '.');
    const row = json(bytes);
    files.validateSubmission(row);
    const expected = 'submissions/' + row.kind + '-' + row.id + '-' + row.version + '.json';
    if (expected !== path) fail('Rename ' + path + ' to ' + expected + ' before review.');
    proposals.set(row, { path, blob, proposalSha256: digest(bytes) });
  }

  const sources = [];
  return {
    additions: [...proposals.keys()],
    async inspect(row, document) {
      sources.push({ ...proposals.get(row), ...await describe(row, document) });
    },
    async finish() {
      if (sources.length !== count || model.stable(await snapshot()) !== model.stable(request))
        fail('The pull request changed during review. Discard this attempt and review the current revision.');
      return { checkedAt: new Date().toISOString(), ...request, sources };
    }
  };
}

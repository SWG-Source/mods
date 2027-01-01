// Browser counterpart of the public registry's submissions CLI. The issuer
// still verifies the repository, permissions and bytes independently.
import { compareVersions, stable, validateCollectionExportShape, validateProject, validateUpgrade } from '../model.mjs';
import { parseData } from '../parse.mjs';
import { checkExport, sha256, validateSource, validateSubmission, verifyDocument } from '../registry/records.mjs';

const LIMIT = 2 * 1024 * 1024;
const SHA = /^[a-f0-9]{40}$/;
const commit = value => typeof value === 'string' && SHA.test(value);
const fail = message => { throw new Error(message); };

function ref(value) {
  if (typeof value !== 'string' || value.length > 240 || !/^[\w.-][\w./+-]*$/.test(value) ||
      value.includes('..') || value.split('/').some(s => !s || s.startsWith('.') || s.endsWith('.') || s.endsWith('.lock')))
    fail('Use the exact GitHub branch or tag. Check its spelling and remove spaces and empty path segments.');
  return value;
}

// Never fetch a pasted URL directly. Derive validated coordinates and
// rebuild each request on a fixed public origin, without query parameters.
function coordinates(input) {
  if (input.url === undefined) {
    const repository = input.repository.replace(/^https:\/\/github\.com\//, '').replace(/\/$/, '');
    const source = validateSource(repository, input.path);
    const type = input.tag ? 'tag' : commit(input.ref) ? 'commit' : 'branch';
    if (input.tag && !input.ref) fail('Enter a tag or choose the default branch.');
    return { ...source, type, name: input.ref ? ref(input.ref) : undefined };
  }
  const url = input.url.replace(/(?:\?(?:plain|raw)=1)?(?:#L\d+(?:-L\d+)?)?$/, '');
  const parts = /^https:\/\/github\.com\/([^/?#]+\/[^/?#]+)\/(?:blob|raw)\/(.+)$/.exec(url)
    || /^https:\/\/raw\.githubusercontent\.com\/([^/?#]+\/[^/?#]+)\/(.+)$/.exec(url);
  if (!parts) fail('Open the exported JSON file on GitHub and copy its file link. For a repository link, choose Repository and path.');
  const [, repository, tail] = parts;
  const match = /^(?:refs\/(heads|tags)\/)?([^/]+)\/(.+)$/.exec(tail);
  if (!match) fail('The GitHub link needs both a revision and the path to the file.');
  const [, family, revision, path] = match;
  const name = ref(revision.replace(/%2f/gi, '/'));
  const type = family === 'tags' ? 'tag' : family === 'heads' ? 'branch' : commit(name) ? 'commit' : 'auto';
  return { ...validateSource(repository, path), name, type };
}

function limited(response) {
  const retry = response.headers.get('retry-after');
  const after = /^\d+$/.test(retry) ? Date.now() + Number(retry) * 1000 : Date.parse(retry);
  const reset = response.headers.get('x-ratelimit-remaining') === '0'
    ? Number(response.headers.get('x-ratelimit-reset')) * 1000 : 0;
  const next = new Date(Math.max(Date.now() + 60_000, after || 0, reset || 0));
  return Number.isFinite(next.getTime()) ? 'Try again after ' + next.toLocaleString() + '.' : 'Try again later.';
}

async function read(url, label, signal, missingOK = false) {
  signal.throwIfAborted();
  const request = new AbortController();
  const stop = () => request.abort();
  const timer = setTimeout(stop, 20_000);
  signal.addEventListener('abort', stop, { once: true });
  try {
    const response = await fetch(url, {
      method: 'GET', credentials: 'omit', redirect: 'manual', mode: 'cors',
      referrerPolicy: 'no-referrer', cache: 'no-store', signal: request.signal,
      headers: { Accept: url.startsWith('https://api.github.com/') ? 'application/vnd.github+json' : 'application/json' },
    });
    const overflow = label + ' exceeds 2 MiB. Use a smaller export or choose a different revision.';
    if (response.status !== 200 || Number(response.headers.get('content-length')) > LIMIT) {
      await response.body?.cancel().catch(() => {});
      if (response.status === 200) fail(overflow);
      if (response.status === 404 && missingOK) return null;
      if (response.status === 404) fail(label + ' was not found. Check the public repository, revision and path, including capitals.');
      if (response.status === 403 || response.status === 429)
        fail('GitHub limited requests. ' + limited(response));
      if (response.type === 'opaqueredirect' || (response.status >= 300 && response.status < 400))
        fail('GitHub redirected this request. Use the current repository name and file link.');
      fail('GitHub could not return the requested file (HTTP ' + response.status + '). Try again later.');
    }
    if (!response.body) fail(label + ' has no readable content.');
    const reader = response.body.getReader();
    const chunks = [];
    let size = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > LIMIT) {
          await reader.cancel().catch(() => {});
          fail(overflow);
        }
        if (value.byteLength) chunks.push(value);
      }
    } finally { reader.releaseLock(); }
    if (!size) fail(label + ' is empty. Commit a complete export and try again.');
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return bytes;
  } catch (error) {
    if (signal.aborted) throw error;
    if (request.signal.aborted) fail('GitHub did not respond within 20 seconds. Please try again.');
    if (error instanceof TypeError) fail('Could not read the public GitHub source. Check your connection and try again.');
    throw error;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', stop);
  }
}

function decode(bytes) {
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { fail('Save the public JSON as UTF-8 and commit it again.'); }
  if (text.startsWith('version https://git-lfs.github.com/spec/'))
    fail('This is a Git LFS pointer. Commit the JSON itself as a regular file.');
  return parseData(text);
}

async function locate(source, signal) {
  const api = async (path, label, missingOK = false) => {
    const bytes = await read('https://api.github.com/repos/' + source.repository + path, label, signal, missingOK);
    return bytes ? decode(bytes) : null;
  };
  const repo = await api('', 'The repository');
  if (repo?.private !== false || typeof repo.full_name !== 'string' ||
      repo.full_name.toLowerCase() !== source.repository.toLowerCase() ||
      !Number.isSafeInteger(repo.id) || !Number.isSafeInteger(repo.owner?.id) ||
      repo.owner.login !== repo.full_name.split('/')[0])
    fail('GitHub returned a different repository or owner. Confirm the current public source.');
  const identity = {
    repository: repo.full_name, owner: repo.owner.login, ownerId: repo.owner.id, repositoryId: repo.id,
    archived: repo.archived === true, name: ref(source.name ?? repo.default_branch)
  };
  const name = identity.name;
  if (source.type === 'commit') {
    const exact = await api('/git/commits/' + name, 'The commit');
    if (exact?.sha !== name) fail('GitHub could not confirm the exact commit.');
    return { ...identity, type: 'commit', revision: name };
  }
  if (source.type !== 'tag') {
    const branch = await api('/branches/' + encodeURIComponent(name), 'The branch', true);
    if (branch !== null) {
      if (branch.name !== name || !commit(branch.commit?.sha)) fail('GitHub returned a different branch or a missing commit.');
      return { ...identity, type: 'branch', revision: branch.commit.sha };
    }
    if (source.type !== 'auto')
      fail('Branch not found. For a name containing a slash, choose Repository and enter the full branch name.');
  }
  const tag = await api('/git/ref/tags/' + encodeURIComponent(name), 'The tag', true);
  if (tag?.ref !== 'refs/tags/' + name)
    fail('No matching GitHub revision. For a branch or tag containing a slash, choose Repository and enter the full name.');
  let target = tag.object;
  for (let i = 0; target?.type === 'tag' && i < 5; i++) {
    if (!commit(target.sha)) fail('GitHub returned an invalid tag reference.');
    const annotated = await api('/git/tags/' + target.sha, 'The annotated tag');
    if (annotated?.sha !== target.sha) fail('The tag changed during review. Check the file again.');
    target = annotated.object;
  }
  if (target?.type !== 'commit' || !commit(target.sha)) fail('Choose a tag that points to a commit.');
  return { ...identity, type: 'tag', revision: target.sha };
}

function identify(data) {
  if (data?.kind === 'outpost-collection') {
    validateCollectionExportShape(data);
    if (data.collection.revisions.some(row => row.revision > data.revision))
      fail('Select the latest revision before exporting this collection.');
    return { kind: 'collection', id: data.collection.id, version: String(data.revision) };
  }
  if (data?.capability || data?.manifest || data?.kind === 'outpost-setup')
    fail('Choose a full project or collection export. Individual manifests and player setups lack the public listing and release history.');
  if (data?.format === 'outpost-submission/1')
    fail('This file is already a proposal. Choose the original export linked by the proposal.');
  validateProject(data);
  const version = data.releases.map(r => r.manifest.version).sort(compareVersions).at(-1);
  return { kind: 'project', id: data.id, version };
}

// Follow the publish step, including exact earlier histories, collection
// choices and releases that were bundled without a reviewed download.
async function compareListing(row, data, bytes, catalog, files) {
  const project = row.kind === 'project';
  const group = project ? 'projects' : 'collections';
  const versions = item => project ? item.releases : item.revisions;
  const version = record => project ? record.manifest.version : String(record.revision);
  const compare = project ? compareVersions : (a, b) => Number(a) - Number(b);
  const dependencies = record => project ? record.manifest.requires : [record.required, record.optional];
  const item = project ? data : data.collection;
  const current = catalog[group].find(old => old.id === row.id);
  const approved = files.find(file => file.kind === row.kind && file.id === row.id && file.version === row.version);
  const selected = versions(item).find(record => version(record) === row.version);
  const old = current && versions(current).map(version);
  const latest = old?.sort(compare).at(-1);
  const known = old?.includes(row.version);
  let comparison = current ? 'update' : 'new';
  let changedPins = false;
  let candidate = catalog;
  if (known) {
    comparison = approved ? 'published' : 'bundle';
  } else {
    if (current) {
      const added = versions(item).filter(record => !old.includes(version(record)));
      if (added.length !== 1 || version(added[0]) !== row.version || compare(row.version, latest) <= 0)
        fail('Keep every published release and add one newer version at a time. The current listing is at ' + latest + '.');
      const previous = versions(current).find(record => version(record) === latest);
      changedPins = stable(dependencies(previous)) !== stable(dependencies(selected));
    }
    const listings = current ? catalog[group].map(record => record === current ? item : record) : [...catalog[group], item];
    candidate = { ...catalog, sequence: catalog.sequence + 1, [group]: listings };
    validateUpgrade(catalog, candidate);
  }
  if (row.format) await verifyDocument(row, bytes, candidate);
  else checkExport(row, data, candidate);
  return { item, selected, approved, comparison, changedPins, latest, choices: data.choices || [] };
}

export async function checkProposal(input, catalog, files, signal, progress) {
  if (!catalog || !Array.isArray(files)) fail('The signed catalog or file list is unavailable. Reload the page before continuing.');
  if (!globalThis.crypto?.subtle) fail('Open Outpost over HTTPS to verify your GitHub file.');
  if (input.file) {
    const file = input.file;
    if (file.size < 1 || file.size > LIMIT || !/\.json$/i.test(file.name))
      fail('Choose one nonempty Outpost JSON export no larger than 2 MiB.');
    progress('Reading your export in this tab…');
    const bytes = new Uint8Array(await file.arrayBuffer());
    signal.throwIfAborted();
    const document = decode(bytes);
    const row = { ...identify(document), bytes: bytes.length, sha256: await sha256(bytes) };
    return reviewExport(row, null, document, bytes, catalog, files, signal);
  }
  const source = coordinates(input);
  progress('Looking up the public repository and commit…');
  const identity = await locate(source, signal);
  progress('Reading the file at commit ' + identity.revision.slice(0, 10) + '…');
  const bytes = await read('https://raw.githubusercontent.com/' + identity.repository + '/' +
    identity.revision + '/' + source.path, 'The JSON file', signal);
  progress('Checking the release, dependencies and published history…');
  const document = decode(bytes);
  const row = {
    format: 'outpost-submission/1', ...identify(document), repository: identity.repository,
    revision: identity.revision, path: source.path, bytes: bytes.byteLength, sha256: await sha256(bytes)
  };
  validateSubmission(row);
  return reviewExport(row, identity, document, bytes, catalog, files, signal);
}

async function reviewExport(row, identity, document, bytes, catalog, files, signal) {
  try {
    const result = await compareListing(row, document, bytes, catalog, files);
    signal.throwIfAborted();
    return { row, identity, ...result };
  } catch (error) {
    const current = (row.kind === 'project' ? catalog.projects : catalog.collections).find(item => item.id === row.id);
    if (current) {
      const present = row.kind === 'project' ? current.releases.some(r => r.manifest.version === row.version)
        : current.revisions.some(r => String(r.revision) === row.version);
      const reason = present ? 'This release is already listed. Keep its original history and publish edits as a new release. '
        : 'Keep the original credit, terms and release history when updating this listing. ';
      throw Object.assign(new Error(reason + error.message), { listing: row.kind + '/' + row.id });
    }
    throw error;
  }
}

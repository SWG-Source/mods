#!/usr/bin/env node
// Review public, pinned Outpost exports. This tool cannot publish, sign or install.
import { createHash } from 'node:crypto';
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { readPullRequest } from './pull-request.mjs';

const MAX = 2 * 1024 * 1024;
const SHA = /^[a-f0-9]{40}$/;
const FORMAT = 'outpost-submission/1';
const now = () => new Date().toISOString();
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const fail = message => { throw new Error(message); };

async function rules(web) {
  if (!web || !isAbsolute(web)) fail('Supply the absolute path to a trusted local web-client directory.');
  const load = file => import(pathToFileURL(join(web, file)).href);
  const { parseData } = await load('public/outpost/parse.mjs');
  const model = await load('public/outpost/model.mjs');
  const files = await load('outpost/registry-files.mjs');
  const json = bytes => parseData(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  function read(path) {
    const stat = statSync(path);
    if (!stat.isFile() || stat.size < 1 || stat.size > MAX) fail('Choose a JSON file between 1 byte and 2 MiB.');
    return json(readFileSync(path));
  }
  return { files, model, read, json, load };
}

function retryTime(response) {
  const retry = response.headers.get('retry-after');
  const reset = Number(response.headers.get('x-ratelimit-reset')) * 1000;
  const wait = /^\d+$/.test(retry) ? Date.now() + Number(retry) * 1000 : Date.parse(retry);
  const time = Math.max(Date.now() + 60_000, wait || 0,
    response.headers.get('x-ratelimit-remaining') === '0' ? reset : 0);
  return new Date(time).toISOString();
}

// Never send credentials or follow redirects to another repository. Count
// decoded bytes as well as any declared length to bound compressed responses.
async function readPublic(url, label, signal, limit) {
  try {
    return await receive(url, label, signal, limit);
  } catch (error) {
    if (signal?.aborted) throw error;
    const reason = error.name === 'TimeoutError' ? 'The GitHub request timed out.' :
      error instanceof TypeError ? 'Check the GitHub connection and try again.' : error.message;
    throw Object.assign(new Error(reason), { unavailable: true, retryAt: error.retryAt });
  }
}

async function receive(url, label, signal, limit = MAX) {
  const response = await fetch(url, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'JAFFM-Outpost-review' },
    signal: AbortSignal.any([AbortSignal.timeout(20_000), ...(signal ? [signal] : [])]),
    redirect: 'manual', credentials: 'omit'
  });
  if (response.status !== 200) {
    await response.body?.cancel();
    const status = response.status;
    if (status === 403 || status === 429) {
      const retryAt = retryTime(response);
      throw Object.assign(new Error(`GitHub limited access to ${label} (HTTP ${status}). Retry after ${retryAt}.`), { retryAt });
    }
    if (status === 404) fail(`${label} was not found. Check that it exists and is public.`);
    if (status >= 300 && status < 400) fail(`${label} moved. Review its current owner and repository before continuing.`);
    fail(`GitHub returned HTTP ${status} for ${label}.`);
  }
  const encoded = response.headers.get('content-encoding');
  if ((!encoded || encoded === 'identity') && Number(response.headers.get('content-length')) > limit) {
    await response.body?.cancel();
    fail(`${label} exceeds the byte limit (${limit}).`);
  }
  const chunks = [];
  let total = 0;
  for await (const chunk of response.body) {
    total += chunk.length;
    if (total > limit) fail(`${label} exceeds the byte limit (${limit}).`);
    chunks.push(chunk);
  }
  if (!total) fail(`${label} is empty.`);
  return Buffer.concat(chunks, total);
}

function latestVersion(document, model) {
  if (document?.kind === 'outpost-collection') {
    model.validateCollectionExportShape(document);
    const { collection, revision } = document;
    if (collection.revisions.some(row => row.revision > revision))
      fail('Select the latest revision before exporting this collection.');
    return { kind: 'collection', id: collection.id, version: String(revision) };
  }
  model.validateProject(document);
  const version = document.releases.map(row => row.manifest.version).sort(model.compareVersions).at(-1);
  return { kind: 'project', id: document.id, version };
}

async function pinned({ repository, revision, path }, schema, signal, approved) {
  schema.files.validateSource(repository, path);
  if (typeof revision !== 'string' || !SHA.test(revision)) fail('Use a full lowercase GitHub commit SHA.');
  const bytes = await readPublic(`https://raw.githubusercontent.com/${repository}/${revision}/${path}`,
    `${repository}/${path} at ${revision}`, signal, approved?.bytes);
  const digest = sha256(bytes);
  if (approved && (bytes.length !== approved.bytes || digest !== approved.sha256))
    fail('The public file differs from the recorded byte count or SHA-256. Hold it for review.');
  const document = schema.json(bytes);
  const fields = latestVersion(document, schema.model);
  const row = { format: FORMAT, ...fields, repository, revision, path, bytes: bytes.length, sha256: digest };
  schema.files.validateSubmission(row);
  if (approved && schema.model.stable(row) !== schema.model.stable(approved))
    fail('The export kind, ID or latest version differs from the proposal.');
  return { document, bytes, row };
}

// Reviewed JSON is data only. The publisher checks catalog dependencies and
// version history before admitting a submission to a candidate publication.
export async function inspectSubmission(row, web, { signal } = {}) {
  const schema = await rules(web);
  schema.files.validateSubmission(row);
  const { document, bytes } = await pinned(row, schema, signal, row);
  return { document, bytes };
}

function validRef(ref) {
  if (typeof ref !== 'string' || ref.length > 240 || !/^[\w.-][\w./+-]*$/.test(ref) ||
      ref.includes('..') || ref.split('/').some(s => !s || s.startsWith('.') || s.endsWith('.') || s.endsWith('.lock')))
    fail('Use a branch or tag with ordinary letters, numbers, dots, slashes, underscores, hyphens or plus signs.');
  return ref;
}

function refChoice(options) {
  const { ref, tag, 'latest-release': latest } = options;
  if ([ref, tag, latest].filter(x => x !== undefined).length > 1)
    fail('Choose one of --ref, --tag or --latest-release.');
  if (latest) return { type: 'latest-release' };
  if (tag !== undefined) return { type: 'tag', name: validRef(tag) };
  if (ref === undefined) return { type: 'default' };
  if (SHA.test(ref)) return { type: 'commit', name: ref };
  return { type: 'branch', name: validRef(ref) };
}

function coordinates(options) {
  const raw = options.repository;
  if (!raw) fail('Supply --repository OWNER/REPO or a public GitHub release URL.');
  if (!raw.startsWith('https://')) return { repository: raw, choice: refChoice(options) };
  const hit = /^https:\/\/github\.com\/([^/?#]+\/[^/?#]+)(?:\/(releases\/tag|commit)\/([^?#]+?))?\/?$/.exec(raw);
  if (!hit) fail('Use a GitHub repository, commit or release URL without a query or fragment.');
  const [, repository, kind, value] = hit;
  if (!kind) return { repository, choice: refChoice(options) };
  if (refChoice(options).type !== 'default') fail('The GitHub URL already selects a revision.');
  if (kind === 'commit' && !SHA.test(value)) fail('Paste a GitHub commit link with its full lowercase SHA.');
  return { repository, choice: kind === 'commit'
    ? { type: 'commit', name: value } : { type: 'release', name: validRef(decodeURIComponent(value)) } };
}

// Cache only the small resolved identity, once per repository per pass.
// A scan sees one commit even if a branch changes halfway through the list.
function github(schema, signal) {
  const cache = new Map();
  async function locate(repository, choice) {
    const api = async (suffix, label) => schema.json(await readPublic(
      'https://api.github.com/repos/' + repository + suffix, label + ' for ' + repository, signal));
    const repo = await api('', 'Repository');
    if (repo.private !== false || repo.full_name?.toLowerCase() !== repository.toLowerCase() ||
        !Number.isSafeInteger(repo.id) || !Number.isSafeInteger(repo.owner?.id) ||
        repo.owner.login !== repo.full_name.split('/')[0])
      fail('GitHub returned a different repository or owner. Confirm the current public source.');
    const owner = {
      repository: repo.full_name, repositoryId: repo.id, owner: repo.owner.login,
      ownerId: repo.owner.id, archived: repo.archived, defaultBranch: repo.default_branch
    };
    if (choice.type === 'commit') {
      const commit = await api('/git/commits/' + choice.name, 'Commit');
      if (commit.sha !== choice.name) fail('The requested GitHub commit was not resolved.');
      return { ...owner, ref: 'commit', revision: choice.name };
    }
    if (choice.type === 'branch' || choice.type === 'default') {
      const name = validRef(choice.name ?? repo.default_branch);
      const branch = await api('/branches/' + encodeURIComponent(name), `Branch ${name}`);
      if (branch.name !== name || !SHA.test(branch.commit?.sha))
        fail('GitHub returned a different branch or a missing commit.');
      return { ...owner, ref: 'branch', name, revision: branch.commit.sha };
    }

    let name = choice.name, release;
    if (choice.type !== 'tag') {
      const item = name ? await api('/releases/tags/' + encodeURIComponent(name), 'Published release')
        : await api('/releases/latest', 'Latest published release');
      if (item.draft || (name ? item.tag_name !== name : item.prerelease) || !Number.isSafeInteger(item.id))
        fail('The release is unavailable, unpublished or carries a different tag.');
      release = item.id;
      name = validRef(item.tag_name);
    }
    // target_commitish can be a moving branch. Resolve the actual tag,
    // peeling annotated tags to a commit before building any raw URL.
    const tag = await api('/git/ref/tags/' + encodeURIComponent(name), `Tag ${name}`);
    if (tag.ref !== 'refs/tags/' + name) fail('The exact GitHub tag was not found.');
    let target = tag.object;
    for (let depth = 0; target?.type === 'tag' && depth < 5; depth++) {
      if (!SHA.test(target.sha)) fail('Missing annotated tag reference.');
      const annotated = await api('/git/tags/' + target.sha, 'Annotated tag');
      if (annotated.sha !== target.sha) fail('The annotated tag changed during review.');
      target = annotated.object;
    }
    if (target?.type !== 'commit' || !SHA.test(target.sha)) fail('The tag must point to a commit.');
    return { ...owner, ref: 'tag', name, release, revision: target.sha };
  }
  return async (repository, path, choice) => {
    schema.files.validateSource(repository, path);
    const key = JSON.stringify([repository, choice]);
    if (!cache.has(key)) cache.set(key, locate(repository, choice));
    return cache.get(key);
  };
}

function credits({ row, document }) {
  const item = document.collection || document;
  return {
    title: item.title, credit: item.by,
    ...(item.license !== undefined && { license: item.license }),
    ...(item.source !== undefined && { declaredSource: item.source }),
    ...(document.choices !== undefined && { choices: document.choices }),
    link: `https://github.com/${row.repository}/blob/${row.revision}/${row.path}`
  };
}

// Resolve the repository separately from downloading its pinned bytes. The
// current owner's numerical ID is evidence for a human reviewer, not consent.
function provenance(schema) {
  const locate = github(schema);
  return async (row, document) => {
    const source = await locate(row.repository, row.path, { type: 'commit', name: row.revision });
    return { row, source, ...credits({ row, document }) };
  };
}

export async function reviewPullRequest(number, web, baseline) {
  const schema = await rules(web);
  return readPullRequest(number, baseline, schema, readPublic, provenance(schema));
}

async function propose(options, schema, signal) {
  const { repository, choice } = coordinates(options);
  const source = await github(schema, signal)(repository, options.path, choice);
  const proposal = await pinned({ ...source, path: options.path }, schema, signal);
  for (const key of ['id', 'version', 'kind']) {
    if (options[key] !== undefined && options[key] !== proposal.row[key])
      fail(`The export uses ${key} ${proposal.row[key]}. Check the intended release.`);
  }
  console.error(JSON.stringify({
    source, ...credits(proposal), id: proposal.row.id, version: proposal.row.version,
    review: 'Confirm repository ownership, credit, terms and dependency pins.'
  }, null, 2));
  const record = JSON.stringify(proposal.row, null, 2) + '\n';
  if (!options.out) process.stdout.write(record);
  else {
    writeFileSync(options.out, record, { flag: 'wx', mode: 0o600 });
    console.error(`Wrote ${options.out}. Review locally. Nothing was submitted.`);
  }
}

const HELP = `JAFFM Outpost · review public GitHub exports with a trusted Web Client checkout

  node tools/submissions.mjs propose --web DIR --repository OWNER/REPO --path FILE.json
       [--ref BRANCH_OR_COMMIT | --tag TAG | --latest-release] [--out PROPOSAL.json]
       [--kind project|collection] [--id ID] [--version VERSION]
  node tools/submissions.mjs inspect PROPOSAL.json --web DIR
  node tools/submissions.mjs scan --web DIR [--registry DIR] [--public-key FILE] [--fingerprint SHA256]
       [--repository OWNER/REPO] [--ref BRANCH | --latest-release]
  node tools/submissions.mjs monitor --web DIR [scan options] [--interval MINUTES]

A repository URL, full commit link or release tag link may replace OWNER/REPO.
Scans use outpost-registry for SWG Source starters and the default branch elsewhere. Monitoring is foreground only.
Review output never approves, publishes, installs or sends a submission.`;

function parse(argv) {
  const [command, ...args] = argv;
  const shared = ['web', 'help'];
  const scan = ['repository', 'registry', 'public-key', 'fingerprint', 'ref', 'latest-release'];
  const flags = {
    propose: ['repository', 'ref', 'tag', 'latest-release', 'path', 'out', 'kind', 'version', 'id'],
    inspect: [], scan, monitor: [...scan, 'interval']
  };
  if (!command || command === '--help') return null;
  if (!Object.hasOwn(flags, command)) fail(HELP);
  const options = Object.fromEntries([...shared, ...flags[command]].map(name => [
    name, { type: ['help', 'latest-release'].includes(name) ? 'boolean' : 'string' }
  ]));
  const { values, positionals, tokens } = parseArgs({ args, options, tokens: true, allowPositionals: true });
  if (values.help) return null;
  const seen = new Set();
  for (const token of tokens.filter(t => t.kind === 'option')) {
    if (seen.has(token.name)) fail('Specify --' + token.name + ' only once.');
    seen.add(token.name);
  }
  if (!values.web || positionals.length !== (command === 'inspect' ? 1 : 0)) fail(HELP);
  return { command, options: values, file: positionals[0] };
}

async function main(argv) {
  const args = parse(argv);
  if (!args) return console.log(HELP);
  const { command, options, file } = args;
  const web = resolve(options.web);
  const schema = await rules(web);
  if (command === 'propose') return propose(options, schema);
  if (command === 'inspect') {
    const row = schema.read(file);
    const { document } = await inspectSubmission(row, web);
    const details = await provenance(schema)(row, document);
    console.log(JSON.stringify({ checkedAt: now(), ...details }, null, 2));
    return;
  }
  await monitor(command, options, schema);
}


function compare(kind, a, b, model) {
  return kind === 'project' ? model.compareVersions(a, b) : Number(a) - Number(b);
}

function newest(rows, model) {
  const latest = new Map();
  for (const row of rows) {
    const key = row.kind + '/' + row.id;
    const prior = latest.get(key);
    if (!prior || compare(row.kind, row.version, prior.version, model) > 0) latest.set(key, row);
  }
  return [...latest.values()];
}

// Preserve the catalog's history and validate dependency pins without changing
// the accepted catalog in memory or writing a candidate to the registry.
function checkUpdate(prior, next, catalog, schema) {
  const { model } = schema;
  const project = prior.kind === 'project';
  const group = project ? 'projects' : 'collections';
  const listing = project ? next.document : next.document.collection;
  const before = catalog[group].find(item => item.id === prior.id);
  const pin = item => project ? item.manifest.version : String(item.revision);
  const entries = item => project ? item.releases : item.revisions;
  const dependencies = row => project ? row.manifest.requires : [row.required, row.optional];
  const previous = new Map(entries(before).map(row => [pin(row), row]));
  const added = entries(listing).filter(row => !previous.has(pin(row)));
  const later = version => compare(prior.kind, version, prior.version, model) > 0;
  if (added.length !== 1 || !later(pin(added[0])))
    fail('Review each new release separately in ascending order. Do not backfill older versions.');
  const changed = {
    ...catalog, sequence: catalog.sequence + 1,
    [group]: catalog[group].map(item => item.id === prior.id ? listing : item)
  };
  model.validateUpgrade(catalog, changed);
  schema.files.verifyDocument(next.row, next.bytes, changed);
  if (model.stable(dependencies(previous.get(prior.version))) !== model.stable(dependencies(added[0])))
    fail('Dependency pins changed. Review required and optional releases before proposing this update.');
}

async function scan(rows, catalog, schema, choice, owners, signal) {
  const locate = github(schema, signal);
  const results = [];
  let retryAt;
  for (const current of rows) {
    signal.throwIfAborted();
    const item = { current };
    results.push(item);
    if (retryAt) {
      Object.assign(item, { status: 'deferred', retryAt });
      continue;
    }
    try {
      // The bundled exports live beside this registry. Its repository's
      // default branch is the unrelated archive collection.
      const starter = current.repository === 'SWG-Source/mods' && current.path.startsWith('starters/');
      const selector = starter && choice.type === 'default' ? { type: 'branch', name: 'outpost-registry' } : choice;
      const source = await locate(current.repository, current.path, selector);
      item.source = source;
      if (source.repository !== current.repository)
        fail('The canonical owner or repository spelling changed. Confirm its provenance.');
      const identity = source.ownerId + '/' + source.repositoryId;
      if (owners.has(current.repository) && owners.get(current.repository) !== identity)
        fail('The owner or repository ID changed during monitoring. Reconfirm control of this source.');
      owners.set(current.repository, identity);
      const next = await pinned({ ...source, path: current.path }, schema, signal);
      item.observed = next.row;
      if (current.kind !== next.row.kind || current.id !== next.row.id)
        fail('The export kind or listing ID changed. Review as a separate submission.');
      if (current.sha256 === next.row.sha256 && current.bytes === next.row.bytes) {
        schema.files.verifyDocument(current, next.bytes, catalog);
        item.status = 'unchanged';
        continue;
      }
      const difference = compare(current.kind, next.row.version, current.version, schema.model);
      if (!difference) fail('The bytes changed under a published version. Export a new version.');
      if (difference < 0) fail('The source is older than the approved release. Check the selected branch or tag.');
      // Require the original reviewed bytes to remain retrievable too.
      const prior = await pinned(current, schema, signal, current);
      schema.files.verifyDocument(current, prior.bytes, catalog);
      checkUpdate(current, next, catalog, schema);
      item.status = 'candidate';
      item.review = credits(next);
    } catch (error) {
      signal.throwIfAborted();
      item.status = error.unavailable ? 'unavailable' : 'held';
      item.reason = error.message;
      if (error.retryAt) item.retryAt = retryAt = error.retryAt;
    }
  }
  return { results, retryAt };
}

async function monitor(command, options, schema) {
  const repeating = command === 'monitor';
  const choice = refChoice(options);
  if (choice.type === 'commit') fail('Scan a moving branch or latest release. Use inspect for a fixed commit.');
  const minutes = options.interval ?? '60';
  if (!/^[1-9]\d*$/.test(minutes) || +minutes > 1440 || +minutes < 5)
    fail('Choose a foreground check interval between 5 and 1440 minutes.');
  const directory = options.registry ? resolve(options.registry) : join(import.meta.dirname, '..', 'outpost');
  const signing = await schema.load('outpost/host/sign.mjs');
  // Read the independently trusted local key just once. Updating the public
  // registry directory must never silently change a running monitor's trust.
  const key = signing.readPublicKey(options['public-key'] ?? join(directory, 'public.pem'));
  const fingerprint = signing.fingerprint(key);
  if (options.fingerprint !== undefined && fingerprint !== options.fingerprint)
    fail('The publisher key differs from the independently trusted fingerprint.');
  const owners = new Map();
  const controller = new AbortController();
  const stop = () => controller.abort();
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  const { signal } = controller;
  let accepted, resume;
  try {
    do {
      const startedAt = now();
      let report;
      try {
        const catalog = signing.verifyEnvelope(schema.read(join(directory, 'v1/catalog.json')), key);
        const index = schema.files.checkFileIndex(schema.read(join(directory, 'v1/files.json')), key, catalog);
        if (accepted) {
          schema.model.validateUpgrade(accepted.catalog, catalog);
          const pin = row => [row.kind, row.id, row.version].join('/');
          const known = new Map(index.files.map(row => [pin(row), row]));
          if ((catalog.sequence === accepted.catalog.sequence && index.files.length !== accepted.index.files.length) ||
              accepted.index.files.some(row => !known.has(pin(row)) ||
                schema.model.stable(known.get(pin(row))) !== schema.model.stable(row)))
            fail('The file index changed a previously approved record or reused a sequence.');
        }
        accepted = { catalog, index };
        let rows = newest(index.files, schema.model);
        if (options.repository !== undefined) {
          rows = rows.filter(row => row.repository.toLowerCase() === options.repository.toLowerCase());
        }
        if (!rows.length) fail('No approved releases match this source selection.');
        // Resume near the first deferred listing rather than repeatedly
        // draining the API allowance on the same leading repositories.
        const cursor = rows.findIndex(row => row.kind + '/' + row.id === resume);
        if (cursor > 0) rows = [...rows.slice(cursor), ...rows.slice(0, cursor)];
        report = await scan(rows, catalog, schema, choice, owners, signal);
        const limited = report.results.find(row => row.retryAt)?.current;
        resume = limited && limited.kind + '/' + limited.id;
        report.sequence = catalog.sequence;
        if (!repeating && report.results.some(row => !['candidate', 'unchanged'].includes(row.status)))
          process.exitCode = 2;
      } catch (error) {
        if (!accepted || !repeating || signal.aborted) throw error;
        report = { error: error.message, lastAcceptedSequence: accepted.catalog.sequence };
      }
      const interval = Math.max(Number(minutes) * 60_000, (Date.parse(report.retryAt) || 0) - Date.now());
      console.log(JSON.stringify({
        startedAt, finishedAt: now(), fingerprint, ...report,
        nextCheck: repeating ? new Date(Date.now() + interval).toISOString() : undefined
      }, null, repeating ? 0 : 2));
      if (repeating) await delay(interval, undefined, { signal });
    } while (repeating && !signal.aborted);
  } catch (error) {
    if (!signal.aborted) throw error;
  } finally {
    process.off('SIGINT', stop);
    process.off('SIGTERM', stop);
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) main(process.argv.slice(2)).catch(error => {
  console.error('Outpost review:', error.message);
  process.exitCode = 1;
});

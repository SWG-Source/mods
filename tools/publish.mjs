#!/usr/bin/env node
// Compile signed release data in a new directory. Nothing here can push to Git,
// install a mod, start a server, or load code from a submitted project.
import { createHash, createPublicKey, sign } from 'node:crypto';
import { existsSync, mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { inspectSubmission } from './submissions.mjs';

const help = `node tools/publish.mjs COMMAND --web DIR --fingerprint SHA256 [--registry outpost]
  prepare [--initialize] --out NEW_DRAFT [--core CLIENT_AND_FEATURES.json] SUBMISSION.json ...
  sign [--initialize] --draft DIR --approve SHA256 --private-key KEY --out NEW_RELEASE
  verify [--live] [--audit]
The registry directory contains public.pem, registry.json and, after the first
publication, v1/catalog.json and v1/files.json. Use a trusted Web Client checkout.
Compare the public fingerprint with an independent copy before preparing a release.`;
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const fail = message => { throw new Error(message); };
const key = row => [row.kind, row.id, row.version].join('\0');
const sort = (a, b) => key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0;
const inside = (parent, path) => {
  const part = relative(realpathSync(parent), path);
  return !isAbsolute(part) && part !== '..' && !part.startsWith('..' + sep);
};

function options(command, args) {
  const extra = {
    prepare: ['initialize', 'core', 'out'],
    sign: ['initialize', 'draft', 'approve', 'private-key', 'out'],
    verify: ['live', 'audit'],
  };
  if (!Object.hasOwn(extra, command)) fail(help);
  const opts = Object.fromEntries(['web', 'registry', 'fingerprint', ...extra[command]].map(name =>
    [name, { type: ['initialize', 'live', 'audit'].includes(name) ? 'boolean' : 'string', multiple: true }]));
  const { values, positionals } = parseArgs({ args, options: opts, strict: true, allowPositionals: command === 'prepare' });
  const result = Object.create(null);
  for (const [name, entries] of Object.entries(values)) {
    if (entries.length !== 1 || !entries[0]) fail('Supply one value for --' + name + '.');
    result[name] = entries[0];
  }
  if (!result.web || !result.fingerprint || (command !== 'verify' && !result.out) ||
      (command === 'sign' && (!result.draft || !result.approve || !result['private-key']))) fail(help);
  return { ...result, submissions: positionals };
}

async function run([command, ...args]) {
  if (command === '--help' || command === '-h') return console.log(help);
  const opt = options(command, args);
  const web = realpathSync(opt.web);
  const dir = realpathSync(opt.registry ?? 'outpost');
  const load = file => import(pathToFileURL(join(web, file)).href);
  const { readCatalog, readDocument, readPublicKey, readSigningKey, verifyEnvelope, fingerprint } =
    await load('outpost/host/sign.mjs');
  const { registryDescriptor } = await load('outpost/registry.mjs');
  const { validateSubmission, verifyDocument, checkFileIndex, fetchDocument } = await load('outpost/registry-files.mjs');
  const { stable, validateUpgrade, compareVersions } = await load('public/outpost/model.mjs');
  const digest = data => hash(stable(data));
  const publicKey = readPublicKey(join(dir, 'public.pem'));
  const descriptor = readDocument(join(dir, 'registry.json'));
  const identity = registryDescriptor(descriptor, { official: descriptor.id === 'swg-source', managed: true });
  if (!identity.files || identity.keyId !== opt.fingerprint || fingerprint(publicKey) !== opt.fingerprint)
    fail('The descriptor, file index address, public key and trusted fingerprint must agree.');
  const bundled = readCatalog();
  const previous = join(dir, 'v1');
  if (opt.initialize && existsSync(previous)) fail('Use --initialize only before the first publication.');
  if (!opt.initialize && !existsSync(previous)) fail('Restore the prior publication or explicitly initialize a new registry.');
  const current = opt.initialize ? bundled : verifyEnvelope(readDocument(join(previous, 'catalog.json')), publicKey);
  const oldIndex = opt.initialize ? null : checkFileIndex(readDocument(join(previous, 'files.json')), publicKey, current);
  const oldFiles = new Map((oldIndex?.files ?? []).map(row => [key(row), row]));
  if (command === 'verify') {
    validateUpgrade(bundled, current);
    if (opt.live) {
      const { createFeed } = await load('outpost/feed.mjs');
      const client = createFeed(identity, bundled);
      const saved = await client.check(null);
      const accepted = client.publication(saved);
      if (!accepted.current || !accepted.index || digest(accepted.current) !== digest(current) ||
          digest(accepted.index) !== digest(oldIndex))
        fail(client.describe(saved).error ?? accepted.fileError ?? 'The live catalog or index differs from the local release.');
    }
    let bytes = 0;
    if (opt.audit) for (const row of oldFiles.values()) bytes += (await fetchDocument(row, current)).length;
    console.log(JSON.stringify({ sequence: current.sequence, fingerprint: identity.keyId, files: oldFiles.size,
      catalogSha256: digest(current), indexSha256: digest(oldIndex), live: !!opt.live, ...(opt.audit && { verifiedBytes: bytes }) }, null, 2));
    return;
  }

  // A draft is only a proposed input. Recompile from the trusted baseline and
  // immutable GitHub objects again before opening the private key.
  const draft = command === 'sign' ? readDocument(join(opt.draft, 'review.json')) : null;
  const additions = draft ? draft.additions : opt.submissions.map(file => readDocument(file));
  if (!Array.isArray(additions) || additions.length > 256) fail('Review at most 256 files in one publication.');
  const core = draft ? draft.core : opt.core ? readDocument(opt.core) : null;
  if (!additions.length && !core) fail('Select one or more submissions or supply a reviewed core change.');
  if (core && (!core.client || !Array.isArray(core.features) || Object.keys(core).length !== 2))
    fail('A core document contains only the client and features fields.');
  if (current.previews?.length || bundled.previews?.length)
    fail('Use a public catalog without local previews.');
  const catalog = structuredClone(current);
  if (core) Object.assign(catalog, core);
  catalog.sequence = Math.max(current.sequence, bundled.sequence) + 1;
  catalog.publishedAt = draft ? draft.publishedAt : new Date().toISOString();
  const files = new Map(oldFiles);
  for (const row of additions) {
    validateSubmission(row);
    if (files.has(key(row))) fail('Already published or repeated in this batch: ' + row.id + ' at ' + row.version);
    files.set(key(row), row);
  }
  const versionOrder = (a, b) => a.kind === b.kind && a.id === b.id
    ? a.kind === 'project' ? compareVersions(a.version, b.version) : Number(a.version) - Number(b.version) : sort(a, b);
  additions.sort(versionOrder);
  const checked = [];
  let total = 0;
  for (const row of additions) {
    total += row.bytes;
    if (total > 16 * 1024 * 1024) fail('Split this review into batches of at most 16 MiB.');
    const { document, bytes } = await inspectSubmission(row, web);
    const project = row.kind === 'project';
    const item = project ? document : document.collection;
    const group = project ? catalog.projects : catalog.collections;
    const at = group.findIndex(entry => entry.id === item.id);
    if (at === -1) group.push(item);
    else {
      const old = group[at];
      const versions = entry => project ? entry.releases.map(r => r.manifest.version) : entry.revisions.map(r => String(r.revision));
      const compare = project ? compareVersions : (a, b) => Number(a) - Number(b);
      const pins = versions(old);
      const latest = pins.sort(compare).at(-1);
      // Existing bundled releases may acquire a verified download. Never
      // overwrite their content or add a backdated release under an old ID.
      if (!pins.includes(row.version)) {
        const added = versions(item).filter(version => !pins.includes(version));
        if (added.length !== 1 || added[0] !== row.version || compare(row.version, latest) <= 0)
          fail('Review one newer release at a time for ' + row.id + '.');
        group[at] = item;
      }
    }
    checked.push({ row, bytes });
  }
  validateUpgrade(current, catalog);
  validateUpgrade(bundled, catalog);
  for (const { row, bytes } of checked) verifyDocument(row, bytes, catalog);
  const index = { format: 'outpost-files/1', sequence: catalog.sequence,
    catalogSha256: digest(catalog), files: [...files.values()].sort(sort) };
  for (const envelope of [{ catalog }, { index }])
    if (Buffer.byteLength(stable({ ...envelope, signature: ' '.repeat(88) })) > 2097152)
      fail('A signed document would exceed 2 MiB. Reduce this release.');
  const review = { format: 'outpost-review/1', fingerprint: identity.keyId, descriptorSha256: digest(descriptor),
    priorCatalog: digest(current), priorIndex: oldIndex && digest(oldIndex), publishedAt: catalog.publishedAt,
    catalogSha256: index.catalogSha256, indexSha256: digest(index), core, additions };
  const approval = digest(review);
  const result = { sequence: catalog.sequence, fingerprint: identity.keyId, files: files.size, reviewedBytes: total,
    catalogSha256: index.catalogSha256, indexSha256: digest(index), approval };
  const out = resolve(opt.out);
  const parent = realpathSync(dirname(out));
  const root = resolve(import.meta.dirname, '..');
  if ([root, dir, web].some(location => inside(location, parent)))
    fail('Use a new directory outside the registry and Web Client checkouts.');
  const write = (name, data) => writeFileSync(join(out, name), stable(data), { flag: 'wx', mode: 0o600, flush: true });
  if (command === 'prepare') {
    mkdirSync(out, { mode: 0o700 });
    write('catalog.json', catalog);
    write('files.json', index);
    write('review.json', review);
    console.log(JSON.stringify(result, null, 2));
    return;
  }
  if (approval !== opt.approve || digest(draft) !== approval ||
      digest(readDocument(join(opt.draft, 'catalog.json'))) !== index.catalogSha256 ||
      digest(readDocument(join(opt.draft, 'files.json'))) !== review.indexSha256)
    fail('The draft, base, sources or approval changed. Prepare and review again.');
  if ([root, dir, web, opt.draft].some(location => inside(location, realpathSync(opt['private-key']))))
    fail('Keep signing material outside every release, draft and source directory.');
  const privateKey = readSigningKey(opt['private-key']);
  if (fingerprint(createPublicKey(privateKey)) !== identity.keyId) fail('Choose the signing key for the approved publisher.');
  const signature = data => sign(null, Buffer.from(stable(data)), privateKey).toString('base64');
  const feed = { catalog, signature: signature(catalog) };
  const downloads = { index, signature: signature(index) };
  verifyEnvelope(feed, publicKey);
  checkFileIndex(downloads, publicKey, catalog);
  mkdirSync(out, { mode: 0o700 });
  write('catalog.json', feed);
  write('files.json', downloads);
  console.log(JSON.stringify({ ...result, signed: true }, null, 2));
}

run(process.argv.slice(2)).catch(error => {
  console.error('Publication stopped. ' + error.message);
  process.exitCode = 1;
});

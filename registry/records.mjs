// Browser implementation of the file checks used by the registry publisher and
// Web Client. Callers must verify the two publisher signatures before trusting a row.
import {
  assertId, compareVersions, stable, validateCatalog, validateCollectionExport, validateProject, validateRef
} from '../model.mjs';
import { parseData } from '../parse.mjs';

const LIMIT = 2 * 1024 * 1024;
export async function sha256(bytes) {
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
}
const digest = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
const rowKeys = ['format', 'kind', 'id', 'version', 'repository', 'revision', 'path', 'bytes', 'sha256'];

function exact(record, keys, name) {
  if (!record || typeof record !== 'object' || ![Object.prototype, null].includes(Object.getPrototypeOf(record)) ||
      Reflect.ownKeys(record).length !== keys.length || !keys.every(key => {
        const field = Object.getOwnPropertyDescriptor(record, key);
        return field?.enumerable && Object.hasOwn(field, 'value');
      })) throw new Error(`Check the fields in the ${name}.`);
}

// Also used by the publisher before it has downloaded and hashed the file.
export function validateSource(repository, path) {
  if (typeof repository !== 'string' || repository.length > 140 ||
      !/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?\/[A-Za-z0-9_.-]{1,100}$/.test(repository) ||
      repository.split('/')[0].includes('--') || /(?:\.git|\.)$/i.test(repository))
    throw new Error('Use a public GitHub owner/repository name without a URL or .git suffix.');
  if (typeof path !== 'string' || path.length > 240 || !path.endsWith('.json') ||
      path.split('/').length > 12 || !path.split('/').every(part => /^[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(part)))
    throw new Error('Choose a relative .json path of up to 12 plain names and 240 characters.');
  return { repository, path };
}

export function validateSubmission(row) {
  exact(row, rowKeys, 'submission');
  if (row.format !== 'outpost-submission/1' || !['project', 'collection'].includes(row.kind))
    throw new Error('Choose a format 1 project or collection submission.');
  if (row.kind === 'project') validateRef({ project: row.id, version: row.version });
  else {
    assertId(row.id);
    if (typeof row.version !== 'string' || !/^[1-9][0-9]{0,5}$/.test(row.version))
      throw new Error('Use a collection revision from 1 to 999999 with no leading zeroes.');
  }
  validateSource(row.repository, row.path);
  if (typeof row.revision !== 'string' || !/^[0-9a-f]{40}$/.test(row.revision))
    throw new Error('Pin the file to the full Git commit ID in lowercase hexadecimal.');
  if (!Number.isSafeInteger(row.bytes) || row.bytes < 1 || row.bytes > LIMIT)
    throw new Error('Choose a nonempty Outpost JSON file of at most 2 MiB.');
  if (!digest(row.sha256)) throw new Error('Supply the file SHA-256 as 64 lowercase hexadecimal digits.');
  return row;
}

const history = (kind, item) => kind === 'project' ? item.releases : item.revisions;
const versionOf = (kind, entry) => kind === 'project' ? entry.manifest.version : String(entry.revision);

function requireListing(row, listings) {
  const item = listings[row.kind].get(row.id);
  if (!item || !history(row.kind, item).some(entry => versionOf(row.kind, entry) === row.version))
    throw new Error(`The signed catalog has no ${row.kind} ${row.id} at ${row.version}. Refresh the catalog.`);
  return item;
}

function listingMaps(catalog) {
  validateCatalog(catalog);
  const index = items => new Map(items.map(item => [item.id, item]));
  return { project: index(catalog.projects), collection: index(catalog.collections) };
}

export async function validateIndex(index, catalog) {
  exact(index, ['format', 'sequence', 'catalogSha256', 'files'], 'file index');
  if (index.format !== 'outpost-files/1' || !Array.isArray(index.files))
    throw new Error('Expected a signed format 1 file index.');
  const listings = listingMaps(catalog);
  if (index.sequence !== catalog.sequence || !digest(index.catalogSha256) ||
      index.catalogSha256 !== await sha256(new TextEncoder().encode(stable(catalog))))
    throw new Error('The file index belongs to a different catalog. Refresh the signed catalog and index together.');
  let previous;
  for (const row of index.files) {
    validateSubmission(row);
    const key = [row.kind, row.id, row.version].join('\0');
    if (previous !== undefined && key <= previous)
      throw new Error('Sort the file index by kind, ID and version with one file per release.');
    previous = key;
    requireListing(row, listings);
  }
  return index;
}

// Keep every previously reviewed pin, including its source and exact digest.
export function validateIndexUpgrade(previous, next) {
  if (previous.sequence===next.sequence && stable(previous)!==stable(next))
    throw new Error('The publisher changed the index without a new release number.');
  const key = row => [row.kind, row.id, row.version].join('\0');
  const pins = new Map(next.files.map(row => [key(row), row]));
  for (const row of previous.files) {
    const successor = pins.get(key(row));
    if (!successor || stable(successor) !== stable(row))
      throw new Error('A reviewed file changed. Retaining the previous registry.');
  }
}

async function verifyBytes(row, bytes, catalog, listing) {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength !== row.bytes || await sha256(bytes) !== row.sha256)
    throw new Error('The downloaded bytes differ from the reviewed file. Refresh the catalog before retrying.');
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { throw new Error('The reviewed file must contain UTF-8 JSON.'); }
  return checkHistory(row, parseData(text), catalog, listing);
}

// Author files have no GitHub identity until they are committed. The history
// checks can run before publication without granting a download any trust.
export function checkExport(release, document, catalog) {
  return checkHistory(release, document, catalog, requireListing(release, listingMaps(catalog)));
}

function checkHistory(row, document, catalog, listing) {
  const { kind, id, version } = row;
  const project = kind === 'project';
  const item = project ? validateProject(document) : validateCollectionExport(document, catalog).collection;
  if (item.id !== id || item.by !== listing.by || item.source !== listing.source || item.license !== listing.license)
    throw new Error(`The reviewed file does not match the published identity or license of ${id}.`);
  if (!project && String(document.revision) !== version)
    throw new Error(`The collection file must select revision ${version}.`);

  // An older export may have the former title, description or cover. Its
  // complete release records and all dependency pins must still match.
  const all = history(kind, listing);
  const expected = new Map();
  for (const record of all) {
    const pin = versionOf(kind, record);
    if (project ? compareVersions(pin, version) <= 0 : Number(pin) <= Number(version))
      expected.set(pin, record);
  }
  const records = history(kind, item);
  if (expected.size !== records.length || records.some(record => {
    const published = expected.get(versionOf(kind, record));
    return !published || stable(record) !== stable(published);
  })) throw new Error(`The file does not contain the exact published history of ${id} through ${version}.`);
  if (expected.size === all.length && ['title', 'description', 'art'].some(key => item[key] !== listing[key]))
    throw new Error(`The current file does not match the published listing for ${id}.`);
  return document;
}

export async function verifyDocument(row, bytes, catalog) {
  const listing = requireListing(validateSubmission(row), listingMaps(catalog));
  return verifyBytes(row, bytes, catalog, listing);
}

// Public, read-only catalog. Neither downloaded JSON nor a linked repository
// determines a trust anchor, a script URL, or a gateway destination.
import { stable, validateCatalog, validateUpgrade } from '../model.mjs';
import { parseData } from '../parse.mjs';
import { sha256, validateIndex, validateIndexUpgrade, verifyDocument } from './records.mjs';
import bundledCatalog from '../outpost/v1/catalog.json' with { type: 'json' };
import bundledFiles from '../outpost/v1/files.json' with { type: 'json' };

export const registryRoot = 'https://raw.githubusercontent.com/SWG-Source/mods/outpost-registry/outpost/';
export const publisher = '5de75d0f5be4752d3996d27899abd268c2f392bc3153780482268c226e06e305';
const keySpki = 'MCowBQYDK2VwAyEAPweFJfn4mpqKaLMJtuM9VmY6yQ8W5Y+41MBxUyBQBXc=';
const bundledHashes = [
  '637b94d29cd53afeefac5a300e24e956579ee9fd4a00100b5b4c1d6ad71c8036',
  '376aad6fdf9a982b057b978ff16dfb3fe8778eb38b09250b628319b9f8ab5ecb'
];
const limit = 2 * 1024 * 1024;
const encode = value => new TextEncoder().encode(stable(value));
const from64 = value => Uint8Array.from(atob(value), c => c.charCodeAt(0));
const decode = bytes => parseData(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
const checkedPair = pair => ({catalog:pair[0].catalog, index:pair[1].index, pair});

async function getBytes(url, signal, max = limit) {
  const response = await fetch(url, {
    signal, cache: 'no-store', redirect: 'error', credentials: 'omit',
    mode: 'cors', referrerPolicy: 'no-referrer', headers: { Accept: 'application/json' }
  });
  if (!response.ok || !response.body) {
    throw new Error(response.status === 429 ? 'GitHub is limiting requests. Try again later.' :
      'GitHub could not serve the requested release (HTTP ' + response.status + ').');
  }
  // Transfer lengths can describe a compressed file. Enforce the bound on decoded bytes.
  const reader = response.body.getReader();
  let size = 0;
  const chunks = [];
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > max) {
        await reader.cancel();
        throw new Error('The file exceeds its allowed size.');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const part of chunks) {
    bytes.set(part, at);
    at += part.length;
  }
  return bytes;
}

async function verifyEnvelope(envelope, field, key) {
  if (!envelope || typeof envelope !== 'object' || Object.keys(envelope).length !== 2 ||
      !Object.hasOwn(envelope, field) || typeof envelope.signature !== 'string' ||
      !/^[A-Za-z0-9+/]{86}==$/.test(envelope.signature)) throw new Error('Expected a signed registry document.');
  const sig = from64(envelope.signature);
  if (sig.length !== 64 || btoa(String.fromCharCode(...sig)) !== envelope.signature ||
      !await crypto.subtle.verify('Ed25519', key, sig, encode(envelope[field])))
    throw new Error('The registry signature could not be verified.');
}

async function verifyPair(pair, key, previous) {
  if (!Array.isArray(pair) || pair.length !== 2) throw new Error('The registry is incomplete.');
  await Promise.all([verifyEnvelope(pair[0], 'catalog', key), verifyEnvelope(pair[1], 'index', key)]);
  const release = checkedPair(pair);
  validateUpgrade(previous.catalog, release.catalog);
  await validateIndex(release.index, release.catalog);
  validateIndexUpgrade(previous.index, release.index);
  return release;
}

// Keep one pair, atomically, with no profiles, access credentials or player identifiers.
// Another tab may publish a more recent record while the current tab is fetching.
const storeName = 'releases';
async function cache(record) {
  if (!globalThis.indexedDB) return null;
  return new Promise(resolve => {
    let finished = false;
    let db;
    const finish = (result = null) => {
      clearTimeout(timer);
      db?.close();
      finished = true;
      resolve(result);
    };
    const timer = setTimeout(finish, 1200);
    const req = indexedDB.open('jaffm-outpost.swg-source.mods.registry.1', 1);
    req.onupgradeneeded = () => req.result.createObjectStore(storeName);
    req.onerror = req.onblocked = () => finish();
    req.onsuccess = () => {
      db = req.result;
      if (finished) return db.close();
      db.onversionchange = () => db.close();
      try {
        const tx = db.transaction(storeName, record ? 'readwrite' : 'readonly');
        const store = tx.objectStore(storeName);
        const lookup = store.get(publisher);
        let result;
        tx.onabort = tx.onerror = () => finish();
        tx.oncomplete = () => finish(result);
        lookup.onsuccess = () => {
          const old = lookup.result;
          if (record && !(Number.isSafeInteger(old?.sequence) && old.sequence > record.sequence)) {
            store.put(record, publisher);
            result = record;
          } else result = old;
        };
      } catch { finish(); }
    };
  }).catch(() => null);
}

async function verifyCache(record, key, previous) {
  if (!record || record.sequence <= previous.catalog.sequence) return previous;
  const restored = await verifyPair([parseData(record.catalog), parseData(record.files)], key, previous);
  if (restored.catalog.sequence !== record.sequence) throw new Error('Stored release numbers do not agree.');
  return restored;
}

export async function openRegistry() {
  if (!globalThis.crypto?.subtle)
    throw new Error('Open Outpost in an up-to-date browser over HTTPS to verify the public registry.');
  const pair = [bundledCatalog, bundledFiles];
  const hashes = await Promise.all(pair.map(item => sha256(encode(item))));
  if (hashes.some((hash, i) => hash !== bundledHashes[i]))
    throw new Error('The built-in catalog and site are from different releases. Reload this page.');
  const builtIn = checkedPair(pair);
  validateCatalog(builtIn.catalog);
  await validateIndex(builtIn.index, builtIn.catalog);
  const spki = from64(keySpki);
  if (await sha256(spki) !== publisher) throw new Error('Publisher key mismatch. Reload this page.');
  let key;
  try {
    key = await crypto.subtle.importKey('spki', spki, 'Ed25519', false, ['verify']);
  } catch (error) {
    if (error.name !== 'NotSupportedError') throw error;
  }
  let release = builtIn;
  if (key) {
    await Promise.all([verifyEnvelope(pair[0], 'catalog', key), verifyEnvelope(pair[1], 'index', key)]);
    try { release = await verifyCache(await cache(), key, builtIn); }
    catch { /* Never let a broken stored copy replace the verified site release. */ }
  }
  const session = {
    release, canRefresh: !!key, checkedAt: null, checking: false,
    source: release === builtIn ? 'bundled' : 'stored',
    warning: key ? '' : 'This browser can show the built-in catalog. For signed updates use a browser with Ed25519 support.'
  };
  let active;
  async function update() {
    const controller = new AbortController();
    const deadline = setTimeout(() => controller.abort(), 12000);
    session.checking = true;
    try {
      const pair = await Promise.all(['catalog', 'files'].map(async file =>
        decode(await getBytes(registryRoot + 'v1/' + file + '.json', controller.signal))));
      let incoming = await verifyPair(pair, key, session.release);
      const changed = incoming.catalog.sequence > session.release.catalog.sequence;
      let cached = true;
      if (changed) {
        const saved = await cache({
          sequence:incoming.catalog.sequence, catalog:JSON.stringify(pair[0]), files:JSON.stringify(pair[1])
        });
        if (saved?.sequence > incoming.catalog.sequence) {
          try { incoming = await verifyCache(saved, key, incoming); }
          catch { cached = false; }
        } else cached = !!saved;
      }
      session.release = incoming;
      session.checkedAt = new Date().toISOString();
      session.source = 'live';
      session.warning = cached ? '' : 'The new release is available in this tab. Browser storage was unavailable.';
      return changed;
    } catch (error) {
      const problem = controller.signal.aborted ? 'GitHub took too long to respond.' :
        error instanceof TypeError ? 'Could not reach the public registry.' : error.message;
      session.warning = problem + ' Showing the last verified catalog.';
      return false;
    } finally {
      session.checking = false;
      controller.abort();
      clearTimeout(deadline);
    }
  }
  session.refresh = () => {
    if (!key) return Promise.resolve(false);
    active ??= update().finally(() => { active = null; });
    return active;
  };
  return session;
}

export async function reviewedFile(release, row, signal) {
  if (!release.index.files.includes(row)) throw new Error('Reopen this listing from the current catalog.');
  const url = 'https://raw.githubusercontent.com/' + row.repository + '/' + row.revision + '/' + row.path;
  const bounded = AbortSignal.timeout(18000);
  const bytes = await getBytes(url, signal ? AbortSignal.any([signal, bounded]) : bounded, row.bytes);
  await verifyDocument(row, bytes, release.catalog);
  return bytes;
}

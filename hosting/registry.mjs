// Run the standalone publisher from a trusted local Web Client checkout.
// The web host verifies its own startup snapshot and owns every HTTP route.
import { spawn } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { get } from 'node:http';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const usage = 'node hosting/registry.mjs start|health --web DIR --release DIR --fingerprint SHA256 [--port 8790] [--db FILE [--origin https://mods.example.org]]';
const options = Object.fromEntries(['web', 'release', 'fingerprint', 'port', 'db', 'origin'].map(k => [k, { type: 'string' }]));

function requireValue(ok, message) {
  if (!ok) throw new Error(message);
}

function outside(directory, root) {
  const part = relative(realpathSync(root), realpathSync(directory));
  return isAbsolute(part) || part === '..' || part.startsWith('..' + sep);
}

function start(entry, args) {
  const child = spawn(process.execPath, [entry, ...args], { stdio: 'inherit' });
  child.on('error', error => { console.error(error.message); process.exitCode = 1; });
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => child.kill(signal));
  child.once('exit', (code, signal) => {
    process.exitCode = code ?? (signal === 'SIGTERM' || signal === 'SIGINT' ? 0 : 1);
  });
}

// Always contact loopback. For a TLS deployment, check the virtual host the
// proxy must forward. Never log cookies, browser tokens or response bodies.
function read(port, host, path, limit = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const request = get({
      hostname: '127.0.0.1', port, path, headers: { Host: host },
      agent: false, signal: AbortSignal.timeout(8000)
    }, async res => {
      try {
        requireValue(res.statusCode === 200, path + ' returned HTTP ' + res.statusCode);
        let length = 0;
        const chunks = [];
        for await (const chunk of res) {
          length += chunk.length;
          requireValue(length <= limit, path + ' exceeded the response limit.');
          chunks.push(chunk);
        }
        requireValue(res.complete, path + ' was interrupted.');
        resolve(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
      } catch (error) {
        res.destroy();
        reject(error);
      }
    });
    request.on('error', reject);
  });
}

async function main() {
  const [action, ...args] = process.argv.slice(2);
  if (['--help', '-h'].includes(action)) return console.log(usage);
  const { values: v } = parseArgs({ args, options });
  requireValue(['start', 'health'].includes(action) && v.web && v.release && v.fingerprint && v.db !== '', usage);
  const port = v.port ?? '8790';
  requireValue(/^[1-9]\d{0,4}$/.test(port) && Number(port) <= 65535, 'Choose a port from 1 to 65535.');
  const loopback = 'http://127.0.0.1:' + port;
  const origin = v.origin ?? loopback;
  const url = new URL(origin);
  requireValue((v.db || v.origin === undefined) && (!v.db || (url.origin === origin && (origin === loopback || url.protocol === 'https:'))),
    'Use --origin with --db and an exact HTTPS origin without a trailing slash, or omit it for loopback.');
  const web = realpathSync(v.web);
  const release = realpathSync(v.release);
  if (v.db) {
    requireValue(isAbsolute(v.db) && outside(dirname(v.db), resolve(import.meta.dirname, '..')) &&
      outside(dirname(v.db), release), 'Keep the database outside the registry and release directories. Use an absolute path.');
  }
  const load = name => import(pathToFileURL(join(web, name)).href);
  const { fingerprint, readPublicKey, readEnvelope, readDocument } = await load('outpost/host/sign.mjs');
  const { checkFileIndex } = await load('outpost/registry-files.mjs');
  const { stable } = await load('public/outpost/model.mjs');
  const keyPath = join(release, 'public.pem');
  const key = readPublicKey(keyPath);
  requireValue(fingerprint(key) === v.fingerprint, 'Publisher key mismatch. Check the independent SPKI SHA-256 fingerprint.');
  const catalogPath = join(release, 'v1/catalog.json');
  const filesPath = join(release, 'v1/files.json');
  const signed = readEnvelope(catalogPath, key);
  const files = readDocument(filesPath);
  const index = checkFileIndex(files, key, signed.catalog);
  if (action === 'start') {
    const args = ['--port', port, '--catalog', catalogPath, '--files', filesPath, '--public-key', keyPath];
    if (v.db) args.push('--community', v.db, '--origin', origin);
    return start(join(web, 'outpost/host/serve.mjs'), args);
  }

  const fetchPath = (path, limit) => read(port, url.host, '/outpost/' + path, limit);
  async function stateAt(path) {
    const body = await fetchPath(path, 8 * 1024 * 1024);
    try { return JSON.parse(body); }
    catch { throw new Error(path + ' did not return JSON.'); }
  }
  for (const [path, expected] of [['v1/catalog.json', signed], ['v1/files.json', files]]) {
    requireValue(await fetchPath(path) === stable(expected), path + ' differs from the verified release.');
  }
  const state = await stateAt('api/state');
  requireValue(state.mode === 'catalog' && state.boot?.mode === 'none' && !state.localPreviews &&
    !state.localCaptures && !state.localShip && !state.player && state.community === Boolean(v.db) &&
    stable(state.catalog) === stable(signed.catalog), 'Unexpected host mode, media, community setting or catalog.');
  requireValue((await fetchPath('')).includes('id="outpost"'), 'Catalog interface unavailable.');
  if (v.db) {
    const data = await stateAt('community/state');
    requireValue(data.windowDays === 7 && data.entries && index.files.every(row =>
      Number.isSafeInteger(data.entries[row.kind + '/' + row.id]?.downloads)), 'Community totals unavailable.');
  }
  console.log(JSON.stringify({ status: 'ok', sequence: index.sequence, catalogSha256: index.catalogSha256,
    files: index.files.length, community: state.community, port: Number(port) }));
}

main().catch(error => {
  console.error('Outpost host:', error.message);
  process.exitCode = 1;
});

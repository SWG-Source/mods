import { readDDS } from '../tools/dds.mjs';
import { rooms, raw, indexDigest, itemById } from './residence-kit.mjs';

// Reader for the two IFF layouts in this one release. IFF lengths are big
// endian, the enclosed game records are little endian and not aligned.
const text = new TextDecoder('utf-8', { fatal: true });
function requireArt(condition) {
  if (!condition) throw Error('Unexpected format in the residence artwork.');
}

function *chunks(bytes, start = 0, end = bytes.length, prefix = '') {
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = start;
  while (at < end) {
    requireArt(at + 8 <= end);
    const tag = text.decode(bytes.subarray(at, at + 4));
    const size = data.getUint32(at + 4);
    at += 8;
    requireArt(at + size <= end);
    if (tag === 'FORM') {
      requireArt(size >= 4 && prefix.length < 64);
      const name = text.decode(bytes.subarray(at, at + 4));
      yield* chunks(bytes, at + 4, at + size, prefix + name + '/');
    } else yield [prefix + tag, new DataView(bytes.buffer, bytes.byteOffset + at, size)];
    at += size;
  }
}

function binding(shader, glow) {
  if (shader === 'shader/ply_window_house_window_aa7.sht') return { glass: true };
  const house = /^shader\/of_republic_residence_(light|surface)_(l[0-3])\.sht$/.exec(shader);
  if (house) return { texture: 'residence_' + house[2], luminous: house[1] === 'light' };
  const decor = /^shader\/of_republic_decor_([a-z0-9]+)\.sht$/.exec(shader);
  requireArt(decor);
  return { texture: 'decor_' + decor[1], luminous: glow.includes(decor[1]) };
}

export function readMesh(bytes, glow) {
  const parts = [];
  let material, count, vertices;
  for (const [path, data] of chunks(bytes)) {
    if (!path.startsWith('MESH/0005/SPS /0001/')) continue;
    if (path.endsWith('/NAME')) {
      const name = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
      requireArt(!material && name.at(-1) === 0);
      material = binding(text.decode(name.subarray(0, -1)), glow);
    } else if (path.endsWith('/VTXA/0003/INFO')) {
      requireArt(data.byteLength === 8 && data.getUint32(0, true) === 0x1105);
      count = data.getUint32(4, true);
    } else if (path.endsWith('/VTXA/0003/DATA')) {
      requireArt(count > 0 && data.byteLength === count * 32);
      vertices = new Float32Array(count * 8);
      for (let i = 0; i < vertices.length; i++) {
        const v = data.getFloat32(i * 4, true);
        requireArt(Number.isFinite(v));
        // Reflect position and normal Z. Keep the kit's UV seam splits and
        // DDS row order. Reverse the triangles once for the new handedness.
        vertices[i] = i % 8 === 2 || i % 8 === 5 ? -v : v;
      }
    } else if (path.endsWith('/INDX')) {
      const n = data.getUint32(0, true);
      requireArt(material && vertices && n > 0 && n % 3 === 0 && n * 2 + 4 === data.byteLength);
      const indices = new Uint16Array(n);
      for (let i = 0; i < n; i++) {
        const index = data.getUint16(4 + i * 2, true);
        requireArt(index < count);
        indices[i + [0, 1, -1][i % 3]] = index;
      }
      parts.push({ ...material, vertices, indices });
      material = count = vertices = null;
    }
  }
  requireArt(parts.length && !material && !vertices);
  return parts;
}

export function readFloor(bytes, room) {
  let vertices;
  for (const [path, chunk] of chunks(bytes)) {
    const uint = pos => chunk.getUint32(pos, true);
    const real = pos => chunk.getFloat32(pos, true);
    if (path === 'FLOR/0006/VERT') {
      requireArt(4 + uint(0) * 12 === chunk.byteLength);
      vertices = Array.from({ length: uint(0) }, (_, i) => {
        const at = 4 + 12 * i;
        return { x: real(at), y: real(at + 4), z: -real(at + 8) };
      });
    }
    if (path === 'FLOR/0006/TRIS') {
      requireArt(vertices && uint(0) && 4 + uint(0) * 60 === chunk.byteLength);
      return Array.from({ length: uint(0) }, (_, i) => {
        const at = 4 + 60 * i;
        const [a, b, c] = [0, 4, 8].map(offset => vertices[uint(at + offset)]);
        requireArt(a && b && c);
        const area = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z);
        requireArt(Number.isFinite(area) && Math.abs(area) > .00001);
        return { room, a, b, c, area };
      });
    }
  }
  throw Error('The floor is missing from the residence artwork.');
}

export function floorAt(faces, x, z) {
  for (const face of faces) {
    const { a, b, c, area } = face;
    const u = ((b.z - c.z) * (x - c.x) + (c.x - b.x) * (z - c.z)) / area;
    if (u < -.00001) continue;
    const v = ((c.z - a.z) * (x - c.x) + (a.x - c.x) * (z - c.z)) / area;
    if (v < -.00001 || u + v > 1.00001) continue;
    const y = u * a.y + v * b.y + (1 - u - v) * c.y;
    // The gallery has level ground. The end of the below-grade foundation
    // is for placement on slopes, outside the visible porch.
    if (y >= -.001) return { room: face.room, y };
  }
}

async function download(path, digest, limit, signal) {
  const response = await fetch(raw + path, {
    mode: 'cors', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
    signal: AbortSignal.any([signal, AbortSignal.timeout(25000)])
  });
  if (!response.ok || !response.body) throw Error('The creator’s artwork could not be reached on GitHub.');
  const reader = response.body.getReader();
  const buffers = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > limit) {
        await reader.cancel();
        throw Error('The artwork exceeded its expected size.');
      }
      buffers.push(value);
    }
  } finally { reader.releaseLock(); }
  const data = new Uint8Array(size);
  let offset = 0;
  for (const piece of buffers) { data.set(piece, offset); offset += piece.length; }
  const actual = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', data)),
    part => part.toString(16).padStart(2, '0')).join('');
  if (actual !== digest) throw Error('This file differs from the reviewed Old Flurry release.');
  signal.throwIfAborted();
  return data;
}

// Bound transfer concurrency across the entire gallery. Parts share many
// materials, so even simultaneous requests for the same file do one decode.
export function residenceLibrary(signal) {
  const queue = [], cache = new Map();
  let pending = 0;
  function drain() {
    while (pending < 5 && queue.length) {
      const { run, resolve, reject } = queue.shift();
      if (signal.aborted) { reject(signal.reason); continue; }
      pending++;
      run().then(resolve, reject).finally(() => { pending--; drain(); });
    }
  }
  signal.addEventListener('abort', () => {
    cache.clear();
    for (const entry of queue.splice(0)) entry.reject(signal.reason);
  }, { once: true });
  function once(path, run) {
    if (!cache.has(path)) {
      const job = new Promise((resolve, reject) => {
        queue.push({ run, resolve, reject });
        drain();
      });
      cache.set(path, job);
      job.catch(() => cache.delete(path));
    }
    return cache.get(path);
  }
  const index = () => once('art.json', async () => {
    const json = await download('art.json', indexDigest, 32768, signal);
    return JSON.parse(text.decode(json));
  });
  async function file(path, decode) {
    const { sha256, glow } = await index();
    requireArt(Object.hasOwn(sha256, path));
    return once(path, async () => {
      const data = await download('art/' + path, sha256[path], path.endsWith('.dds') ? 3000000 : 700000, signal);
      return decode(data, glow);
    });
  }
  const mesh = name => file('appearance/mesh/of_republic_' + name + '.msh', readMesh);
  const floor = id => file('appearance/collision/of_republic_residence_' + id + '.flr', bytes => readFloor(bytes, id));
  const texture = key => file('texture/of_republic_' + key + '.dds', readDDS);

  async function finish(parts, faces = []) {
    signal.throwIfAborted();
    const keys = [...new Set(parts.map(p => p.texture).filter(Boolean))];
    const images = await Promise.all(keys.map(texture));
    return { parts, faces, maps: new Map(keys.map((key, i) => [key, images[i]])) };
  }
  async function house(level = 0, cover = false) {
    const cells = cover ? rooms.slice(0, 1) : rooms;
    const [parts, faces] = await Promise.all([
      Promise.all(cells.map(r => mesh('residence_' + r.id + '_l' + level))),
      cover ? [] : Promise.all(cells.map(r => floor(r.id)))
    ]);
    return finish(parts.flat(), faces.flat());
  }
  async function piece(id, level = 0) {
    requireArt(itemById(id));
    // The rug has three levels. The skyline exists at near and medium only.
    const lod = id === 'f13' ? Math.min(level, 2) : level;
    const [base, extra] = await Promise.all([
      mesh(id + '_l' + lod), id === 'f01' && lod < 2 ? mesh('f01_skyline_l' + lod) : []
    ]);
    return finish([...base, ...extra.map(part => ({ ...part, lift: .54 }))]);
  }
  return { house, piece };
}

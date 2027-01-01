// On-demand 3D gallery. Only mounted by the catalog after the kit pin matches.
import * as T from '../preview-media/three.module.js';
import { floorAt } from './residence-art.mjs';
import { rooms, roomById, pieceView } from './residence-kit.mjs';

const rad = Math.PI / 180;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const views = {
  angled: [29, 17], front: [0, 5], side: [90, 8], rear: [180, 12], top: [0, 89.98],
  detail: [32, 21], underside: [20, -56]
};
const up = new T.Vector3(0, 1, 0);

function atlas(dds, anisotropy) {
  const levels = dds.levels.map(({ width, height, pixels }) => ({
    width, height, data: new Uint8Array(pixels.buffer, pixels.byteOffset, pixels.byteLength)
  }));
  const { width, height, data } = levels[0];
  const map = new T.DataTexture(data, width, height);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.mipmaps = levels;
  map.anisotropy = anisotropy;
  map.needsUpdate = true;
  return map;
}

function meshGeometry(part) {
  const buffer = new T.InterleavedBuffer(part.vertices, 8);
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.InterleavedBufferAttribute(buffer, 3, 0));
  geo.setAttribute('normal', new T.InterleavedBufferAttribute(buffer, 3, 3));
  geo.setAttribute('uv', new T.InterleavedBufferAttribute(buffer, 2, 6));
  geo.setIndex(new T.BufferAttribute(part.indices, 1));
  return geo;
}

function studioFloor() {
  const paint = document.createElement('canvas');
  paint.width = paint.height = 512;
  const c = paint.getContext('2d');
  const fade = c.createRadialGradient(256, 256, 0, 256, 256, 256);
  for (const [at, shade] of [[0, '#514c45'], [.115, '#403a33'], [.28, '#272421'], [.6, '#191816'], [1, '#121211']]) {
    fade.addColorStop(at, shade);
  }
  c.fillStyle = fade;
  c.fillRect(0, 0, 512, 512);
  const texture = new T.CanvasTexture(paint);
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = texture.wrapT = T.ClampToEdgeWrapping;
  texture.repeat.setScalar(10);
  texture.offset.setScalar(-4.5);
  const plane = new T.Mesh(new T.PlaneGeometry(100, 100), new T.MeshStandardMaterial({
    map: texture, roughness: 1
  }));
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = -.015;
  plane.receiveShadow = true;
  return plane;
}


// Project the real geometry down onto a small contact-shadow map. Keeping
// this separate from the key light grounds the pieces in enclosed rooms.
function contactMap(bundle, size, center) {
  const canvas = document.createElement('canvas');
  const pixels = 256, span = Math.max(size.x, size.z) * 1.36;
  canvas.width = canvas.height = pixels;
  const paint = canvas.getContext('2d');
  paint.scale(pixels / span, pixels / span);
  paint.translate(span / 2 - center.x, span / 2 - center.z);
  paint.fillStyle = '#000';
  // The skyline is light, and the buried foundation is below the floor.
  for (const { vertices: v, indices, lift, glass } of bundle.parts) {
    if (lift || glass) continue;
    paint.beginPath();
    for (let j = 0; j < indices.length; j += 3) {
      const a = indices[j] * 8, b = indices[j + 1] * 8, c = indices[j + 2] * 8;
      if (Math.min(v[a+1], v[b+1], v[c+1]) < -.03) continue;
      const area = (v[b] - v[a]) * (v[c+2] - v[a+2]) - (v[c] - v[a]) * (v[b+2] - v[a+2]);
      if (area >= 0) continue;
      paint.moveTo(v[a], v[a+2]);
      paint.lineTo(v[b], v[b+2]);
      paint.lineTo(v[c], v[c+2]);
      paint.closePath();
    }
    paint.fill();
  }
  const softer = document.createElement('canvas');
  softer.width = softer.height = pixels;
  const ctx = softer.getContext('2d');
  ctx.shadowColor = '#000';
  ctx.shadowOffsetX = pixels * 2;
  ctx.shadowBlur = 16;
  ctx.drawImage(canvas, -2 * pixels, 0);
  const texture = new T.CanvasTexture(softer);
  const material = new T.MeshBasicMaterial({
    map: texture, transparent: true, depthWrite: false, opacity: .53,
    polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -1
  });
  const plane = new T.Mesh(new T.PlaneGeometry(span, span), material);
  plane.rotation.x = -Math.PI / 2;
  plane.position.set(center.x, -.003, center.z);
  return plane;
}

function rig(scene, cover) {
  const sky = new T.HemisphereLight(0xfff8ec, 0xe6d5c2, 1.82);
  const sun = new T.DirectionalLight(0xfff2de, 2.5);
  const rim = new T.DirectionalLight(0xffdfb4, 1.75);
  scene.add(sky, sun, sun.target, rim);
  sun.castShadow = !cover;
  sun.shadow.mapSize.set(1536, 1536);
  sun.shadow.bias = -.00035;
  sun.shadow.normalBias = .014;
  rim.position.set(4, 5, -6);
  const lamps = new T.Group();
  // Warm pools in the same locations as the module's cell lights.
  function lamp(x, y, z, strength) {
    const point = new T.PointLight(0xffdbac, strength, 7, 1.6);
    point.position.set(x, y, z);
    lamps.add(point);
  }
  for (const x of [-5, 5]) for (const z of [-3.7, 3.7]) lamp(x, 3.85, z, 4);
  for (const r of rooms.slice(2)) lamp(Math.sign(r.x) * 10.8, 3.85, Math.sign(r.z) * 2.8, 4.5);
  for (const x of [-2.2, 2.2]) lamp(x, 2.36, 6.56, 2.7);
  scene.add(lamps);
  return {
    apply(span, walk, object) {
      lamps.visible = walk;
      sky.intensity = walk ? 2.38 : 1.8;
      sun.intensity = walk ? 1.65 : 2.55;
      rim.intensity = walk ? .35 : 1.5;
      sun.position.set(-.85, 1.5, .95).multiplyScalar(span);
      sun.target.position.set(0, object ? span * .22 : 1.8, 0);
      const size = span * .83;
      Object.assign(sun.shadow.camera, {
        left: -size, right: size, top: size, bottom: -size, near: span * .08, far: span * 4
      });
      sun.shadow.camera.updateProjectionMatrix();
      sun.shadow.normalBias = span * .0011;
    },
    dispose() { sun.shadow.dispose(); }
  };
}

function bounds(group) {
  const box = new T.Box3().setFromObject(group, true);
  return { size: box.getSize(new T.Vector3()), center: box.getCenter(new T.Vector3()) };
}

// Fit visible vertices to the current aspect ratio. The house foundation
// extends nine metres below grade and must not shift the focus underground.
function orbitFrame(camera, points, orbit, focus) {
  const { yaw, pitch, panX, panY, zoom } = orbit;
  const n = new T.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  const right = new T.Vector3().crossVectors(up, n).normalize();
  const vertical = new T.Vector3().crossVectors(n, right);
  const halfY = Math.tan(camera.fov * rad / 2);
  const halfX = halfY * camera.aspect;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, near = 0;
  const v = new T.Vector3();
  for (let i = 0; i < points.length; i += 3) {
    v.fromArray(points, i).sub(focus);
    const x = v.dot(right), y = v.dot(vertical), z = v.dot(n);
    near = Math.max(near, z);
    x0 = Math.min(x0, x - z * halfX);
    x1 = Math.max(x1, x + z * halfX);
    y0 = Math.min(y0, y - z * halfY);
    y1 = Math.max(y1, y + z * halfY);
  }
  const d = Math.max(near + .12, (x1 - x0) / (2 * halfX * .89), (y1 - y0) / (2 * halfY * .82));
  const target = focus.clone().addScaledVector(right, (x1 + x0) / 2 - panX * d * halfY)
    .addScaledVector(vertical, (y1 + y0) / 2 + panY * d * halfY);
  camera.position.copy(target).addScaledVector(n, d);
  camera.lookAt(target);
  camera.zoom = zoom;
}

function walkable(faces, obstacles, x, z) {
  const floor = floorAt(faces, x, z);
  if (!floor) return;
  // The ramp and apron overlap in plan at their shared edge. Check the
  // height around the eye as well as the footprint. The sloped approach
  // climbs about 3.5 cm per 20 cm, while the deck edge jumps up to 52 cm.
  for (const [dx, dz] of [[.2, 0], [-.2, 0], [0, .2], [0, -.2]]) {
    const near = floorAt(faces, x + dx, z + dz);
    if (!near || Math.abs(near.y - floor.y) > .05) return;
  }
  for (const box of obstacles) {
    if (x > box.min.x && x < box.max.x && z > box.min.z && z < box.max.z) return;
  }
  return floor;
}

export function createResidenceRenderer(canvas, onPosition, cover = false) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  renderer.shadowMap.enabled = !cover;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(32, 1, .025, 500);
  const floor = studioFloor(), lights = rig(scene, cover);
  const mount = new T.Group(), ray = new T.Raycaster();
  scene.add(mount, floor);
  scene.background = new T.Color(0x211e1b);
  const materials = new Map(), geometries = new Map(), maps = new Map(), contacts = new Map();
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const center = new T.Vector3();
  const orbit = {};
  const eye = {};
  let points, faces, obstacles, active, frame, width, height, wire = false, disposed = false;
  const walking = () => active?.mode === 'interior';

  function appearance(part, bundle) {
    const key = part.glass ? 'glass' : part.texture + (part.luminous ? '/light' : '/base');
    if (materials.has(key)) return materials.get(key);
    let material;
    if (part.glass) {
      // The glass shader ships with the base game. Keep the actual panes,
      // with a subtle transparent material for this standalone preview.
      material = new T.MeshPhongMaterial({
        transparent: true, opacity: .19, color: 0xb2bac2, specular: 0xffffff,
        shininess: 60, depthWrite: false
      });
    } else {
      if (!maps.has(part.texture)) maps.set(part.texture, atlas(bundle.maps.get(part.texture), anisotropy));
      const map = maps.get(part.texture);
      material = part.luminous ? new T.MeshBasicMaterial({ map, color: new T.Color(1.6, 1.6, 1.6) }) :
        new T.MeshStandardMaterial({ map, metalness: .045, roughness: .66 });
    }
    material.wireframe = wire;
    materials.set(key, material);
    return material;
  }

  function makeGroup(bundle, item) {
    const group = new T.Group();
    for (const part of bundle.parts) {
      if (!geometries.has(part.vertices)) geometries.set(part.vertices, meshGeometry(part));
      const mesh = new T.Mesh(geometries.get(part.vertices), appearance(part, bundle));
      mesh.position.y = part.lift || 0;
      mesh.userData.item = item?.id;
      mesh.userData.texture = part.texture;
      mesh.castShadow = !part.glass && !part.lift;
      mesh.receiveShadow = !part.glass;
      group.add(mesh);
    }
    mount.add(group);
    return group;
  }

  function ground(group, bundle, dimensions) {
    const key = bundle.parts[0].vertices;
    if (!contacts.has(key)) {
      const { size, center } = dimensions || bounds(group);
      contacts.set(key, contactMap(bundle, size, center));
    }
    group.add(contacts.get(key));
  }

  function draw() {
    frame = 0;
    if (disposed || !active || (!cover && !canvas.isConnected)) return;
    const w = cover ? (active.item ? 320 : 760) : canvas.clientWidth;
    const h = cover ? (active.item ? 204 : 456) : canvas.clientHeight;
    if (w <= 1 || h <= 1) return;
    if (w !== width || h !== height) {
      width = w; height = h;
      renderer.setPixelRatio(cover ? 1 : Math.min(2, devicePixelRatio || 1, Math.sqrt(3200000 / (w * h))));
      renderer.setSize(w, h, false);
    }
    camera.aspect = w / h;
    const walk = walking(), object = active.mode === 'furniture';
    if (walk) {
      camera.fov = clamp(79 - (camera.aspect - 1) * 13, 59, 88);
      camera.zoom = eye.zoom;
      camera.position.set(eye.x, eye.y + 1.55, eye.z);
      camera.rotation.set(eye.pitch, -eye.yaw, 0, 'YXZ');
      onPosition?.(eye.x, eye.z, eye.yaw, eye.room);
    } else {
      camera.fov = object ? 31 : 34;
      orbitFrame(camera, points, orbit, center);
      if (object && w < 610 && !cover) camera.zoom *= .82;
    }
    floor.visible = walk || !object || orbit.pitch > .025;
    for (const shade of contacts.values()) shade.visible = floor.visible && !wire;
    camera.near = walk ? .025 : object ? .035 : .36;
    camera.far = object ? 80 : 500;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  }
  function invalidate() {
    if (!frame && !disposed) frame = requestAnimationFrame(draw);
  }
  function reset() {
    if (!active) return;
    if (walking()) {
      const room = pieceView(active.focus) || roomById(active.room) || rooms[1];
      const { x, z, targetX, targetZ } = room;
      const here = floorAt(faces, x, z);
      Object.assign(eye, {
        x, y: here.y, z, room: here.room, yaw: Math.atan2(targetX - x, z - targetZ),
        pitch: room.aim != null ? Math.atan2(room.aim - 1.55, Math.hypot(targetX - x, targetZ - z)) :
          room.id === 'salon' || room.id === 'exterior' ? -.055 : -.14, zoom: 1
      });
    } else {
      const [yaw, pitch] = views[active.angle] || views.angled;
      Object.assign(orbit, { yaw: yaw * rad, pitch: pitch * rad, panX: 0, panY: 0, zoom: 1 });
      if (active.item?.id === 'f13' && active.angle === 'detail') orbit.pitch = 57 * rad;
    }
    invalidate();
  }

  function pose() {
    const { yaw, pitch, zoom } = walking() ? eye : orbit;
    const [x, z] = walking() ? [eye.x, eye.z] : [orbit.panX / camera.aspect, orbit.panY];
    return [x, z, yaw % (Math.PI * 2), pitch, zoom].map(n => Number(n.toFixed(5))).join(',');
  }
  function restorePose(value) {
    if (!value || value.length > 96 || !/^-?[0-9.]+(?:,-?[0-9.]+){4}$/.test(value)) return;
    const values = value.split(',').map(Number);
    if (!values.every(Number.isFinite)) return;
    const [x, z, yaw, pitch, zoom] = values;
    if (Math.abs(yaw) > 6.284) return;
    if (walking()) {
      const floor = walkable(faces, obstacles, x, z);
      if (floor?.room !== active.room || Math.abs(pitch) > 1.5 || zoom < .76 || zoom > 3) return;
      Object.assign(eye, floor, { x, z, yaw, pitch, zoom });
    } else {
      if (Math.abs(x) > 1.1 || Math.abs(z) > 1.1 || pitch < (active.item ? -1.571 : .02) ||
          pitch > 1.571 || zoom < .52 || zoom > 12) return;
      const aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
      Object.assign(orbit, { panX: x * aspect, panY: z, yaw, pitch, zoom });
    }
  }
  function display(next, preserve = false) {
    const { bundle, mode, item, staging = [] } = next;
    mount.clear();
    const body = makeGroup(bundle, item);
    const dimensions = bounds(body);
    const { size, center: origin } = dimensions;
    if (mode !== 'interior') ground(body, bundle, dimensions);
    faces = bundle.faces;
    obstacles = [];
    for (const [piece, model] of staging) {
      const group = makeGroup(model, piece);
      const dimensions = bounds(group);
      const { x, z, angle } = piece;
      const y = floorAt(faces, x, z).y;
      group.position.set(x, y + (['f01','f02'].includes(piece.id) ? .015 : .002), z);
      group.rotation.y = angle * rad;
      if (piece.id !== 'f13') {
        obstacles.push(new T.Box3().setFromObject(group, true).expandByScalar(.16));
        ground(group, model, dimensions);
        contacts.get(model.parts[0].vertices).position.y = .002;
      }
    }
    const object = mode === 'furniture';
    const span = object ? Math.max(size.x, size.y, size.z) : 28.5;
    center.copy(object ? origin : new T.Vector3(0, 3.4, 1));
    const visible = [];
    for (const part of bundle.parts) {
      for (let i = 0; i < part.vertices.length; i += 8) {
        if (!object && part.vertices[i + 1] < -.01) continue;
        visible.push(part.vertices[i], part.vertices[i + 1] + (part.lift || 0), part.vertices[i + 2]);
      }
    }
    points = new Float32Array(visible);
    active = next;
    lights.apply(span, walking(), object);
    renderer.shadowMap.needsUpdate = true;
    floor.scale.setScalar(span);
    scene.background.set(walking() ? 0xd5b78b : 0x171613);
    scene.fog = walking() ? new T.Fog(0xd5b78b, 18, 67) : null;
    if (mode !== 'interior') contacts.get(bundle.parts[0].vertices).position.y = -.008;
    if (!preserve || (walking() && !walkable(faces, obstacles, eye.x, eye.z))) reset();
    restorePose(next.pose);
    if (frame) cancelAnimationFrame(frame);
    draw();
    return size;
  }

  function pick(clientX, clientY) {
    if (!active || disposed) return;
    const rect = canvas.getBoundingClientRect();
    const point = new T.Vector2((clientX - rect.left) / rect.width * 2 - 1, 1 - (clientY - rect.top) / rect.height * 2);
    ray.setFromCamera(point, camera);
    const hit = ray.intersectObject(mount).find(h => h.object.userData.texture);
    if (hit) return { ...hit.object.userData, uv: hit.uv.toArray() };
  }
  function look(dx, dy) {
    if (!active) return;
    if (walking()) {
      eye.yaw += dx * .0035 / eye.zoom;
      eye.pitch = clamp(eye.pitch - dy * .0035 / eye.zoom, -1.5, 1.5);
    } else {
      orbit.yaw += dx * .007;
      orbit.pitch = clamp(orbit.pitch + dy * .007, active.item ? -1.56 : .027, 1.57);
    }
    invalidate();
  }
  function pan(dx, dy) {
    if (!active || walking()) return;
    const ratio = 2 / (canvas.clientHeight * orbit.zoom);
    orbit.panX = clamp(orbit.panX + dx * ratio, -camera.aspect * 1.1, camera.aspect * 1.1);
    orbit.panY = clamp(orbit.panY + dy * ratio, -1.1, 1.1);
    invalidate();
  }
  function zoom(factor) {
    if (!active) return;
    if (walking()) eye.zoom = clamp(eye.zoom * factor, .76, 3);
    else orbit.zoom = clamp(orbit.zoom * factor, .52, 12);
    invalidate();
  }
  function move(right, forward) {
    if (!walking()) return;
    const dx = Math.cos(eye.yaw) * right + Math.sin(eye.yaw) * forward;
    const dz = Math.sin(eye.yaw) * right - Math.cos(eye.yaw) * forward;
    const steps = Math.ceil(Math.hypot(dx, dz) / .07);
    for (let i = 0; i < steps; i++) {
      const x = eye.x + dx / steps, z = eye.z + dz / steps;
      if (walkable(faces, obstacles, x, eye.z)) eye.x = x;
      if (walkable(faces, obstacles, eye.x, z)) eye.z = z;
    }
    Object.assign(eye, floorAt(faces, eye.x, eye.z));
    if (active.room !== eye.room) {
      active.room = eye.room;
      active.focus = null;
    }
    invalidate();
  }
  function setWire(value) {
    wire = value;
    for (const material of materials.values()) material.wireframe = wire;
    renderer.shadowMap.needsUpdate = true;
    invalidate();
  }
  const resize = cover ? null : new ResizeObserver(invalidate);
  resize?.observe(canvas);
  function dispose() {
    disposed = true;
    resize?.disconnect();
    cancelAnimationFrame(frame);
    mount.clear();
    lights.dispose();
    floor.geometry.dispose();
    floor.material.map.dispose();
    floor.material.dispose();
    for (const shade of contacts.values()) {
      shade.geometry.dispose();
      shade.material.map.dispose();
      shade.material.dispose();
    }
    for (const map of maps.values()) map.dispose();
    for (const material of materials.values()) material.dispose();
    for (const geometry of geometries.values()) geometry.dispose();
    renderer.dispose();
    if (!renderer.getContext().isContextLost()) renderer.forceContextLoss();
  }
  return { display, pick, pose, lost: () => renderer.getContext().isContextLost(), inside: walking, reset, look, pan, zoom, move, setWire, invalidate, dispose };
}

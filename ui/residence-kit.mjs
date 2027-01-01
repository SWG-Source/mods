// The community listing is bound to this reviewed tree. Future kit revisions
// must opt in explicitly, including the matching art index and shader layout.
const repo = 'edgewoodnm/SWG-2.0-64-bit-Source';
export const revision = 'cbde429f30c9467cbc02a1dabfb59f509bab9aa1';
const modulePath = 'old-flurry/buildings/republic-residence';
const project = 'https://github.com/' + repo;
export const kit = project + '/tree/' + revision + '/' + modulePath;
export const license = project + '/blob/' + revision + '/old-flurry/LICENSE';
export const raw = 'https://raw.githubusercontent.com/' + repo + '/' + revision + '/' + modulePath + '/vanilla/';
export const indexDigest = '99a4d86056268e7c1bb47fbc22753af3a4a51636e3f2fff93de9e4fb85161e38';

export function hasResidence(feature) {
  return feature?.id === 'republic-officers-residence' && feature.source === project &&
    feature.requirement?.trim().split(/\r?\n/).at(-1) === kit;
}

// Coordinates use the gallery's reflected depth axis. Views look from (x,z)
// toward (targetX,targetZ) on the actual FLOR surface.
export const rooms = [
  ['exterior', 'Entrance', 0, 10.8, 0, 0],
  ['salon', 'Salon', -.7, 4.95, 0, -1],
  ['holonet', 'HoloNet room', -8.47, -1.85, -12, -3.3],
  ['workshop', 'Workshop', -8.47, 3.8, -12, 2.35],
  ['bedroom', 'Bedroom', 8.47, -1.85, 12, -3.3],
  ['bath', 'Bath', 8.47, 1.8, 12, 3.35]
].map(([id, label, x, z, targetX, targetZ]) => ({ id, label, x, z, targetX, targetZ }));

// Display names and asset IDs follow bindings.json. Placements here are
// optional gallery staging in metres. The deed delivers an empty residence.
export const furniture = [
  ['f01', 'Hologram Table', 'salon', -3.85, -.55, 0],
  ['f02', 'Crescent Sofa', 'salon', -3.85, -2.5, 0],
  ['f03', 'Locker', 'bedroom', 10.5, -.68, 180],
  ['f04', 'HoloNet Console', 'holonet', -12.93, -2.85, 90],
  ['f05', 'Officer’s Bed', 'bedroom', 12.1, -2.95, -90],
  ['f06', 'Workbench', 'workshop', -12.93, 2.75, 90],
  ['f07', 'Dining Table', 'salon', 4.3, 2.1, 0],
  ['f08', 'Dining Chair', 'salon', 4.3, 3.13, 180],
  ['f09', 'Lounge Chair', 'holonet', -10.28, -3.25, -90],
  ['f10', 'Galley Counter', 'salon', 4.3, -4.95, 0],
  ['f11', 'Serving Bar', 'salon', 4.3, -2.67, 180],
  ['f12', 'Bar Stool', 'salon', 4.3, -1.7, 0],
  ['f13', 'Round Rug', 'salon', -3.85, -.55, 0],
  ['f14', 'Bath', 'bath', 12.78, 2.8, -90],
  ['f15', 'Vanity', 'bath', 10.4, 4.99, 180],
  ['f16', 'Sanitary Unit', 'bath', 11.45, .87, 0]
].map(([id, label, room, x, z, angle], i) => ({ id, label, room, x, z, angle, number: i + 1 }));

// Viewing positions in the staged rooms, facing the named piece. The
// third value is the vertical point of interest above the floor.
const viewpoints = [
  [-2.2, 1.95, .72], [-1.35, .99, .54], [9.03, -3.85, .55], [-9.6, -1.58, 1.04],
  [8.84, -3.95, .55], [-9.65, 1.75, .76], [1.96, 4.55, .56], [2.98, 4.68, .46],
  [-12.05, -1.75, .45], [2.66, -3.48, .77], [1.65, -.15, .55], [3.25, .02, .3],
  [-1.29, 2.2, .01], [9.13, 1.63, .35], [9.07, 2.66, .58], [10.15, 2.61, .42]
];
export function pieceView(id) {
  const item = itemById(id);
  if (!item) return;
  const [x, z, aim] = viewpoints[item.number - 1];
  // The table covers the rug’s centre. Aim at the exposed weave.
  const offset = id === 'f13' ? .98 : 0;
  return { x, z, aim, targetX: item.x + offset, targetZ: item.z + offset, id: item.room };
}

export const roomById = id => rooms.find(room => room.id === id);
export const itemById = id => furniture.find(item => item.id === id);

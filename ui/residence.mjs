import { hasResidence, furniture, rooms, kit, license, itemById, roomById } from './residence-kit.mjs';
import { bindShipInput } from './ship-input.mjs';
import { createMapInspector } from './map-inspector.mjs';
import { copyViewLink, setViewQuery } from './view-link.mjs';

const angles = [['angled', 'Overview'], ['front', 'Front'], ['side', 'Side'], ['rear', 'Rear'], ['top', 'Above']];
const modes = [['exterior', 'Exterior'], ['interior', 'Interior'], ['furniture', 'Furniture'], ['textures', 'Textures']];
const buttons = (list, name) => list.map(([id, label]) =>
  `<button type="button" data-${name}="${id}" aria-pressed="false">${label}</button>`).join('');
const pieceOptions = furniture.map(({ id, label, number }) =>
  `<option value="${id}">${String(number).padStart(2, '0')} · ${label}</option>`).join('');
const chooser = `<div class="res-chooser" hidden>
  <button type="button" data-previous aria-label="Previous furnishing">‹</button>
  <select aria-label="Choose a furnishing" data-piece>${pieceOptions}</select>
  <button type="button" data-next-piece aria-label="Next furnishing">›</button>
  <button type="button" data-all-pieces aria-expanded="false">All 16</button>
</div>`;
const galleryLabel = 'Republic Officer’s Residence';

export function residenceInspector(ctx, feature) {
  if (!hasResidence(feature)) return '';
  const { icon } = ctx;
  return `<section class="ship residence" data-residence aria-label="3D residence and furniture viewer">
    <div class="ship-bar">
      <div role="group" class="ship-tabs" aria-label="Explore the residence">${buttons(modes, 'mode')}</div>
      <div class="ship-options">
        <span class="res-preview">Preview · Demo · Testing</span>
        <select data-lod aria-label="Model detail">
          <option value="0">High detail</option><option value="1">Medium</option>
          <option value="2">Low detail</option><option value="3">Distant</option>
        </select>
        <button type="button" data-wire aria-pressed="false" aria-label="Wireframe" title="Wireframe">${icon('grid')}<span>Wireframe</span></button>
        <button type="button" data-plan aria-pressed="true" aria-label="Floor plan" title="Floor plan" hidden>${icon('layers')}</button>
        <button type="button" data-copy aria-label="Copy view link" title="Copy view link">${icon('link')}</button>
        <button type="button" data-expand title="Expand viewer" aria-label="Expand viewer" aria-pressed="false">
          <svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5"/></svg>
        </button>
      </div>
    </div>
    <div class="res-selector" hidden>
      ${chooser}
      <div class="ship-angles res-rooms" role="group" aria-label="Choose a room" hidden>${buttons(rooms.map(r => [r.id, r.label]), 'room')}</div>
      <button type="button" data-furnish aria-pressed="false" hidden>Show furnishings</button>
      <button type="button" data-in-room hidden>See in room</button>
      <div class="res-maps" hidden>
        <select data-map-source aria-label="Texture source"><option value="house">Residence</option>${pieceOptions}</select>
        <select data-map aria-label="Texture"></select>
        <button type="button" data-model>${icon('back')} Back to 3D</button>
      </div>
    </div>
    <div class="res-list" role="group" aria-label="All 16 furnishings" hidden>${furniture.map(p =>
      `<button type="button" data-object="${p.id}">
        <img alt="" width="320" height="204"><span><b>${String(p.number).padStart(2, '0')}</b> ${p.label}</span>
      </button>`).join('')}</div>
    <div class="ship-stage">
      <canvas class="ship-scene" aria-label="Rotate with arrow keys or drag. Zoom with plus and minus. Walk with WASD inside. Home resets the view." tabindex="0"></canvas>
      <div class="res-map-view" hidden></div>
      <div class="res-position" hidden>
        <div class="res-floor"></div>
        <span data-here></span>
      </div>
      <div class="res-label" hidden></div>
      <div class="ship-walk" role="group" aria-label="Walk" hidden>
        <button type="button" data-move="forward" aria-label="Move forward">↑</button>
        <button type="button" data-move="left" aria-label="Step left">←</button>
        <button type="button" data-move="back" aria-label="Move back">↓</button>
        <button type="button" data-move="right" aria-label="Step right">→</button>
      </div>
      <button type="button" data-enter hidden>Walk inside ${icon('arrow')}</button>
      <div class="ship-zoom" hidden>
        <button type="button" data-out aria-label="Zoom out">−</button>
        <button type="button" data-in aria-label="Zoom in">+</button>
        <button type="button" data-reset>Reset</button>
      </div>
      <div class="res-loading" role="status">
        <span>Loading the residence…</span>
        <button type="button" data-retry hidden>Try again</button>
      </div>
    </div>
    <div class="ship-deck">
      <div class="ship-angles res-angles" role="group" aria-label="Viewing angle">${buttons([...angles, ['underside','Below']], 'angle')}</div>
      <button type="button" data-pick aria-pressed="false" hidden>Pick texture</button>
      <span class="ship-stats"></span>
    </div>
    <div class="ship-hint"></div>
  </section>
  <div class="ship-credit res-credit">
    <span>Old Flurry Development Team · Concept by C1 Jerome SII [SWGR]</span>
    <div class="ship-links">
      <a href="${kit}/vanilla/art" target="_blank" rel="noopener noreferrer">Original artwork ${icon('next')}</a>
      <a href="${license}" target="_blank" rel="noopener noreferrer">Noncommercial license ${icon('next')}</a>
    </div>
  </div>
  <p class="res-note">The residence comes unfurnished. Outpost adds a sample layout, studio lighting and transparent glass. The entrance stays open. The game supplies the door, sign and terminal.</p>`;
}

function viewState() {
  const q = new URLSearchParams(location.hash.split('?')[1]);
  const mode = modes.find(([id]) => id === q.get('view'))?.[0] || 'exterior';
  return {
    mode, item: itemById(q.get('item')) || itemById(q.get('focus')) || furniture[0],
    room: roomById(q.get('room'))?.id || 'salon',
    furnished: q.get('layout') === 'furnished', level: /^[0-3]$/.test(q.get('lod')) ? Number(q.get('lod')) : 0,
    angle: [...angles, ['underside']].find(([id]) => id === q.get('angle'))?.[0] || 'angled',
    grid: mode === 'furniture' && q.get('gallery') === 'all',
    focus: q.get('layout') === 'furnished' && itemById(q.get('focus'))?.room === q.get('room') ? q.get('focus') : null,
    source: itemById(q.get('item'))?.id || 'house', texture: q.get('map') || ''
  };
}

// Draw the actual walkable triangles, omitting the buried part of the apron.
function floorPlan(faces) {
  if (!faces.length) return '';
  const cells = rooms.map(room => {
    const triangles = faces.filter(f => f.room === room.id && Math.min(f.a.y, f.b.y, f.c.y) >= -.001)
      .map(f => `<polygon points="${[f.a,f.b,f.c].map(v => v.x + ',' + v.z).join(' ')}"/>`);
    return `<g data-cell="${room.id}"><title>${room.label}</title>${triangles.join('')}</g>`;
  });
  return `<svg aria-hidden="true" viewBox="-14.25 -6.3 28.5 18.7">
    ${cells.join('')}<g data-bearing><circle r="1"/><path d="M0 -1.1L.7 .6 0 .28 -.7 .6Z"/></g>
  </svg>`;
}

function mapChoices(bundle) {
  return [...bundle.maps.entries()].sort((a, b) => b[1].width * b[1].height - a[1].width * a[1].height);
}
function mapTitle(key, image, i) {
  const kind = key.startsWith('residence_') ? 'Residence atlas' : ({
    decor_display: 'Display', decor_woven: 'Woven pattern', decor_lens: 'Lens', decor_light: 'Lighting'
  })[key] || 'Material ' + String(i + 1).padStart(2, '0');
  return kind + ' · ' + image.width + ' × ' + image.height;
}

function expandControl(root, canvas, signal) {
  const expand = root.querySelector('[data-expand]');
  const overlay = document.createElement('dialog');
  overlay.className = 'ship-overlay';
  overlay.setAttribute('aria-label', 'Expanded residence viewer');
  const resize = open => {
    if (open) {
      root.after(overlay);
      overlay.append(root);
      overlay.showModal();
    } else {
      overlay.close();
      overlay.before(root);
      overlay.remove();
    }
    root.classList.toggle('is-expanded', open);
    expand.title = open ? 'Exit expanded view' : 'Expand viewer';
    expand.setAttribute('aria-label', expand.title);
    expand.setAttribute('aria-pressed', String(open));
    (open && !canvas.hidden ? canvas : expand).focus({ preventScroll: true });
  };
  expand.onclick = () => resize(!overlay.open);
  overlay.oncancel = event => { event.preventDefault(); resize(false); };
  signal.addEventListener('abort', () => { overlay.close(); overlay.remove(); }, { once: true });
}

export function bindResidence(ctx) {
  const root = ctx.root.querySelector('[data-residence]');
  if (!root) return;
  const controller = new AbortController(), { signal } = controller;
  const one = selector => root.querySelector(selector);
  const many = selector => [...root.querySelectorAll(selector)];
  const press = (button, value) => button.setAttribute('aria-pressed', String(value));
  const canvas = one('.ship-scene'), status = one('.res-loading'), hint = one('.ship-hint');
  const plan = one('.res-floor'), position = one('.res-position'), panel = one('.res-map-view');
  const map = createMapInspector(panel, { signal });
  const state = viewState();
  const initialPose = new URLSearchParams(location.hash.split('?')[1]).get('pose');
  let library, viewer, bundle, request = 0, picking = false, ready = false, wire = false, showPlan = true;
  let previous = state.mode === 'textures' ? (state.source === 'house' ? 'exterior' : 'furniture') : state.mode;
  let start;
  const title = () => state.mode === 'furniture' ? state.item.label :
    state.mode === 'interior' ? roomById(state.room).label : galleryLabel;
  const sourceItem = () => state.mode === 'furniture' ? state.item : state.mode === 'textures' ? itemById(state.source) : null;
  const cameraAngle = () => state.mode === 'furniture' && state.angle === 'angled' ? 'detail' : state.angle;
  const setPicking = enabled => {
    picking = enabled;
    press(one('[data-pick]'), enabled);
    root.classList.toggle('is-picking', enabled);
    hints();
  };
  function hints() {
    hint.textContent = picking ? 'Select a surface to see its texture. Press Esc to cancel.' :
      state.mode === 'textures' ? 'Drag to pan · Pinch or scroll to zoom · UV layout shows which triangles use this texture.' :
      state.mode === 'interior' ? 'Drag to look · Walk with WASD or the arrows on screen · Choose a room above.' +
        (state.furnished ? ' Select a piece to inspect it. This layout is an example.' : '') :
        'Tap or click to explore · Drag to orbit · Shift-drag to pan · Pinch or scroll to zoom';
  }
  function linkView() {
    setViewQuery({
      view: state.mode, gallery: state.grid ? 'all' : null, item: sourceItem()?.id,
      pose: null, room: state.mode === 'interior' ? state.room : null,
      angle: ['exterior', 'furniture'].includes(state.mode) ? state.angle : null,
      layout: state.mode === 'interior' && state.furnished ? 'furnished' : null,
      focus: state.mode === 'interior' && state.furnished && itemById(state.focus)?.room === state.room ? state.focus : null,
      lod: state.level || null, map: state.mode === 'textures' ? state.texture : null
    });
  }
  function markRoom(id) {
    state.room = id;
    one('[data-here]').textContent = roomById(id).label;
    many('[data-room]').forEach(b => press(b, b.dataset.room === id));
    many('[data-cell]').forEach(g => g.classList.toggle('current', g.dataset.cell === id));
  }
  function place(x, z, yaw, room) {
    if (room !== state.room) {
      state.focus = null;
      markRoom(room);
      linkView();
    }
    one('[data-bearing]')?.setAttribute('transform', `translate(${x} ${z}) rotate(${yaw * 180 / Math.PI})`);
  }
  let shelfGeneration = 0;
  async function thumbnails(turn) {
    // Draw each high-detail original once, on demand. A single small context
    // is used for the entire picker and released as soon as the tray closes.
    const remaining = many('[data-object]').filter(b => !b.querySelector('img').hasAttribute('src'));
    if (!remaining.length || !library) return;
    const { createResidenceRenderer } = await import('./residence-render.mjs');
    const current = () => shelfGeneration === turn && !signal.aborted;
    let studio;
    try {
      for (const button of remaining) {
        if (!current()) return;
        const item = itemById(button.dataset.object);
        const model = await library.piece(item.id).catch(() => null);
        if (!current()) return;
        if (!model) {
          button.querySelector('img').hidden = true;
          continue;
        }
        if (!studio) {
          const scratch = document.createElement('canvas');
          studio = { canvas: scratch, renderer: createResidenceRenderer(scratch, null, true) };
        }
        studio.renderer.display({ bundle: model, mode: 'furniture', item, angle: 'detail' });
        const thumb = button.querySelector('img');
        thumb.src = studio.canvas.toDataURL('image/webp', .86);
        thumb.hidden = false;
        await new Promise(resolve => setTimeout(resolve, 0));
      }
    } finally { studio?.renderer.dispose(); }
  }
  function showList(open) {
    state.grid = open;
    const turn = ++shelfGeneration;
    const button = one('[data-all-pieces]');
    one('.res-list').hidden = !open;
    root.classList.toggle('res-browsing', open);
    button.textContent = open ? 'Close' : 'All 16';
    button.setAttribute('aria-expanded', String(open));
    if (ready && !open && viewer?.lost()) {
      error('The 3D view was interrupted. Try again when graphics memory is available.');
      return;
    }
    if (ready) linkView();
    if (open) thumbnails(turn).catch(() => {
      if (!signal.aborted && shelfGeneration === turn) ctx.notify('Select a name to open its 3D model.');
    });
  }
  function controls() {
    const { mode, item, level, furnished } = state;
    const interior = mode === 'interior', object = mode === 'furniture', flat = mode === 'textures';
    root.dataset.view = mode;
    many('[data-mode]').forEach(b => press(b, b.dataset.mode === mode));
    many('[data-angle]').forEach(b => press(b, b.dataset.angle === state.angle));
    many('[data-object]').forEach(b => press(b, b.dataset.object === item.id));
    one('.res-selector').hidden = mode === 'exterior';
    one('.res-angles').hidden = interior || flat;
    one('[data-angle=underside]').hidden = !object;
    one('.res-rooms').hidden = !interior;
    one('.res-chooser').hidden = !object;
    one('[data-in-room]').hidden = !object;
    one('[data-in-room]').textContent = 'See in room';
    one('.res-maps').hidden = !flat;
    one('[data-map-source]').value = state.source;
    one('[data-map]').disabled = !ready;
    one('[data-piece]').value = item.id;
    one('[data-all-pieces]').disabled = !ready;
    one('[data-lod]').value = level;
    one('[data-lod] option[value="3"]').disabled = sourceItem()?.id === 'f13';
    one('[data-wire]').hidden = flat;
    one('[data-plan]').hidden = !interior;
    one('[data-furnish]').hidden = !interior;
    one('[data-furnish]').textContent = furnished ? 'Hide furnishings' : 'Show furnishings';
    press(one('[data-furnish]'), furnished);
    position.hidden = !interior || !ready;
    plan.hidden = !showPlan;
    one('.ship-walk').hidden = !interior || !ready;
    one('[data-enter]').hidden = mode !== 'exterior' || !ready;
    one('.ship-zoom').hidden = !ready || flat;
    one('[data-pick]').hidden = !ready || flat;
    one('[data-copy]').disabled = !ready;
    canvas.hidden = flat || !ready;
    panel.hidden = !flat || !ready;
    one('.res-label').hidden = !object || !ready;
    one('.res-label').textContent = item.number + ' / 16   ·   ' + item.label;
    hints();
  }
  function error(message) {
    ready = false;
    controls();
    root.dataset.status = 'error';
    status.hidden = false;
    one('.res-loading span').textContent = message;
    one('[data-retry]').hidden = false;
  }
  function showMap(point) {
    const choices = mapChoices(bundle);
    const select = one('[data-map]');
    select.replaceChildren(...choices.map(([key, image], i) => new Option(mapTitle(key, image, i), key)));
    if (!bundle.maps.has(state.texture)) state.texture = choices[0][0];
    select.value = state.texture;
    const image = bundle.maps.get(state.texture);
    const parts = bundle.parts.filter(p => p.texture === state.texture).map(p => ({
      v: new Uint8Array(p.vertices.buffer), i: new Uint8Array(p.indices.buffer)
    }));
    const label = 'of_republic_' + state.texture + '.dds';
    map.show({ image, parts, kind: 'ship', label, point });
    one('.ship-stats').textContent = label + ' · ' + image.format + ' · ' + image.levels.length + ' mip levels';
  }
  function modelDescription(size, model) {
    const triangles = model.parts.reduce((sum, part) => sum + part.indices.length / 3, 0);
    const metrics = state.mode === 'furniture'
      ? [size.x, size.z, size.y].map(n => n.toFixed(2)).join(' × ') + ' m · W × D × H'
      : '5 rooms';
    one('.ship-stats').textContent = metrics + ' · ' + triangles.toLocaleString('en-US') + ' triangles';
  }

  async function display({ preserve = false, point, grid = false, pose } = {}) {
    const turn = ++request;
    const fresh = () => !signal.aborted && turn === request;
    const { mode, item, furnished } = state;
    if (sourceItem()?.id === 'f13' && state.level === 3) state.level = 2;
    if (mode === 'exterior' && state.angle === 'underside') state.angle = 'angled';
    const level = state.level;
    ready = false;
    root.dataset.status = 'loading';
    setPicking(false);
    showList(false);
    map.clear();
    if (mode === 'interior') markRoom(state.room);
    controls();
    status.hidden = false;
    one('[data-retry]').hidden = true;
    one('.ship-stats').textContent = '';
    one('.res-loading span').textContent = mode === 'textures' ? 'Reading source textures…' :
      mode === 'interior' && furnished ? 'Arranging all 16 furnishings…' : 'Loading ' + title() + '…';
    try {
      const [art, renderer] = await Promise.all([
        import('./residence-art.mjs'), mode === 'textures' ? null : import('./residence-render.mjs')
      ]);
      if (!fresh()) return;
      library ||= art.residenceLibrary(signal);
      const target = sourceItem();
      const model = await (target ? library.piece(target.id, level) : library.house(level));
      if (!fresh()) return;
      const staging = [];
      if (mode === 'interior' && furnished) {
        // Keep navigation responsive if someone changes rooms or exits early.
        for (let i = 0; i < furniture.length; i += 4) {
          const batch = furniture.slice(i, i + 4);
          staging.push(...await Promise.all(batch.map(async p => [p, await library.piece(p.id, level)])));
          if (!fresh()) return;
          one('.res-loading span').textContent = 'Arranging furnishings · ' + staging.length + ' of 16';
        }
      }
      bundle = model;
      ready = true;
      if (mode === 'interior') {
        plan.innerHTML = floorPlan(bundle.faces);
        markRoom(state.room);
      }
      controls();
      if (mode === 'textures') showMap(point);
      else {
        if (viewer?.lost()) throw Error('Graphics are unavailable. Try again to reload the viewer.');
        if (!viewer) {
          try { viewer = renderer.createResidenceRenderer(canvas, place); }
          catch { throw Error('This browser couldn’t start WebGL 2. Check hardware acceleration or open Textures.'); }
          bindShipInput(canvas, root, viewer, signal);
          viewer.setWire(wire);
        }
        const size = viewer.display({ bundle, mode, item: mode === 'furniture' ? item : null,
          room: state.room, focus: state.focus, angle: cameraAngle(), staging, pose }, preserve);
        modelDescription(size, model);
      }
      if (grid) showList(true);
      else linkView();
      root.dataset.status = 'ready';
      status.hidden = true;
    } catch (e) {
      if (!fresh()) return;
      error(e.name === 'TimeoutError' || e.name === 'TypeError' ?
        'The artwork could not load. Check your connection to GitHub and try again.' : e.message);
    }
  }

  function choose(mode, point) {
    if (mode === 'textures' && state.mode !== mode) {
      previous = state.mode;
      state.source = sourceItem()?.id || 'house';
      state.texture = '';
    }
    state.mode = mode;
    display({ point });
  }
  function inspect(id) {
    state.item = itemById(id);
    state.angle = 'angled';
    choose('furniture');
  }
  function visit(id, focus = null) {
    state.focus = focus;
    state.room = id;
    state.mode = 'interior';
    display();
  }
  for (const b of many('[data-mode]')) b.onclick = () => {
    if (b.dataset.mode !== state.mode || !ready) choose(b.dataset.mode);
  };
  for (const b of many('[data-angle]')) b.onclick = () => {
    state.angle = b.dataset.angle;
    display();
  };
  for (const b of many('[data-room]')) b.onclick = () => visit(b.dataset.room);
  for (const b of many('[data-object]')) b.onclick = () => {
    inspect(b.dataset.object);
    one('[data-piece]').focus({ preventScroll: true });
    if (root.getBoundingClientRect().top < 0) root.scrollIntoView({ block: 'start' });
  };
  one('[data-in-room]').onclick = () => { state.furnished = true; visit(state.item.room, state.item.id); };
  one('[data-enter]').onclick = () => visit('salon');
  one('[data-piece]').onchange = e => inspect(e.target.value);
  one('[data-all-pieces]').onclick = () => showList(one('.res-list').hidden);
  one('[data-next-piece]').onclick = () => inspect(furniture[state.item.number % furniture.length].id);
  one('[data-previous]').onclick = () => inspect(furniture[(state.item.number + furniture.length - 2) % furniture.length].id);
  one('[data-furnish]').onclick = () => {
    state.focus = null;
    state.furnished = !state.furnished;
    display({ preserve: !!viewer?.inside() });
  };
  one('[data-map-source]').onchange = e => {
    state.source = e.target.value;
    previous = state.source === 'house' ? 'exterior' : 'furniture';
    state.item = itemById(state.source) || state.item;
    state.texture = '';
    display();
  };
  one('[data-map]').onchange = e => { state.texture = e.target.value; showMap(); linkView(); };
  one('[data-model]').onclick = () => {
    state.mode = previous;
    display({ preserve: !!viewer && previous === 'interior' && viewer.inside() });
  };
  one('[data-retry]').onclick = () => viewer?.lost() ? location.reload() : display();
  one('[data-lod]').onchange = e => {
    state.level = Number(e.target.value);
    display({ preserve: ready });
  };
  one('[data-copy]').onclick = e => {
    const [path, query] = location.hash.split('?');
    const params = new URLSearchParams(query);
    if (!state.grid && state.mode !== 'textures' && viewer) params.set('pose', viewer.pose());
    copyViewLink(ctx, e.currentTarget, path + '?' + params.toString());
  };
  plan.onclick = e => {
    const id = e.target.closest('[data-cell]')?.dataset.cell;
    if (roomById(id)) visit(id);
  };
  one('[data-plan]').onclick = e => {
    showPlan = !showPlan;
    press(e.currentTarget, showPlan);
    plan.hidden = !showPlan;
  };
  one('[data-wire]').onclick = e => {
    wire = !wire;
    press(e.currentTarget, wire);
    viewer?.setWire(wire);
  };
  one('[data-in]').onclick = () => viewer?.zoom(1.25);
  one('[data-out]').onclick = () => viewer?.zoom(.8);
  one('[data-reset]').onclick = () => viewer?.reset();
  one('[data-pick]').onclick = () => setPicking(!picking);
  expandControl(root, canvas, signal);
  root.addEventListener('keydown', event => {
    if (event.key === 'Escape' && (picking || !one('.res-list').hidden)) {
      event.preventDefault();
      setPicking(false);
      showList(false);
    }
  }, { signal });
  canvas.addEventListener('pointerdown', e => {
    start = e.isPrimary ? { x: e.clientX, y: e.clientY } : null;
  }, { signal });
  canvas.addEventListener('click', e => {
    if (!ready || !start || Math.hypot(e.clientX - start.x, e.clientY - start.y) > 4) return;
    const hit = viewer?.pick(e.clientX, e.clientY);
    if (picking && hit) {
      previous = state.mode;
      if (hit.item) state.item = itemById(hit.item);
      state.source = hit.item || 'house';
      state.texture = hit.texture;
      state.mode = 'textures';
      display({ point: hit.uv });
    } else if (hit?.item && state.mode === 'interior' && state.furnished) inspect(hit.item);
  }, { signal });
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    if (state.mode === 'textures' || state.grid) return;
    request++;
    error('The 3D view was interrupted. Try again when graphics memory is available.');
  }, { signal });
  canvas.addEventListener('webglcontextrestored', () => {
    if (state.mode !== 'textures' && !state.grid) display();
  }, { signal });
  display({ grid: state.grid, pose: initialPose });
  return () => { controller.abort(); viewer?.dispose(); };
}

// A listing card gets a small, local render from the real exterior. Never
// download the rooms or the furniture while someone browses the catalog.
let coverURL, painting;
export function residencePoster(feature, hero = false) {
  if (!hasResidence(feature)) return '';
  return `<img class="res-cover${hero ? ' cover' : ''}" data-res-cover alt=""${coverURL ? ' src="' + coverURL + '"' : ''}>`;
}

export function bindResidencePosters({ root }) {
  const images = [...root.querySelectorAll('[data-res-cover]:not([src])')];
  if (!images.length) return;
  const apply = image => { if (image.isConnected && coverURL) image.src = coverURL; };
  if (coverURL) { images.forEach(apply); return; }
  if (painting) {
    images.forEach(image => painting.images.add(image));
    return;
  }
  const controller = new AbortController(), { signal } = controller;
  const job = { images: new Set(images) };
  painting = job;
  const observe = new MutationObserver(() => {
    for (const img of job.images) if (!img.isConnected) job.images.delete(img);
    if (!job.images.size) {
      observe.disconnect();
      if (painting === job) painting = null;
      controller.abort();
    }
  });
  observe.observe(root, { childList: true, subtree: true });
  async function draw() {
    const [{ residenceLibrary }, { createResidenceRenderer }] = await Promise.all([
      import('./residence-art.mjs'), import('./residence-render.mjs')
    ]);
    signal.throwIfAborted();
    const bundle = await residenceLibrary(signal).house(1, true);
    signal.throwIfAborted();
    const canvas = document.createElement('canvas');
    const view = createResidenceRenderer(canvas, null, true);
    try {
      view.display({ bundle, mode: 'exterior', angle: 'angled' });
      coverURL = canvas.toDataURL('image/webp', .9);
      job.images.forEach(apply);
    } finally { view.dispose(); }
  }
  draw().catch(() => {
    for (const image of job.images) image.closest('.photo')?.classList.add('res-no-cover');
  }).finally(() => {
    observe.disconnect();
    if (painting === job) painting = null;
  });
}

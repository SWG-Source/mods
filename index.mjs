import { initCommunity, renderTrending, bindTrending, bindCommunity } from './ui/community.mjs';
import { icon } from './icons.mjs';
import { renderCatalog, bindCatalog, card } from './ui/catalog.mjs';
import { renderCollections, bindCollections } from './ui/collections.mjs';
import { renderCompose, bindCompose } from './ui/compose.mjs';
import { renderShare, bindShare } from './ui/share.mjs';
import { renderUpdates, bindUpdates } from './ui/updates.mjs';
import { renderRegistries, bindRegistries } from './ui/registries.mjs';
import { renderLibrary, bindLibrary } from './ui/library.mjs';
import { createBrowserShelf, refreshShelfButtons } from './ui/browser-shelf.mjs';
import { renderAccent, bindAccent } from './ui/accent.mjs';
import { renderPalette, bindPalette } from './ui/palette.mjs';
import { renderStudio, bindStudio } from './ui/studio.mjs';
import { renderInterfaces, bindInterfaces } from './ui/interfaces.mjs';
import { renderAdapterEditor, bindAdapterEditor } from './ui/adapter-editor.mjs';
import { renderDecorationEditor, bindDecorationEditor } from './ui/decoration-editor.mjs';
import { renderExtensions, bindExtensions } from './ui/extension-editor.mjs';
import { renderReleaseEditor, bindReleaseEditor } from './ui/release-editor.mjs';
import { renderDefinitionsEditor, bindDefinitionsEditor } from './ui/definitions-editor.mjs';
import { renderTypography, bindTypography } from './ui/typography.mjs';
import { renderHud, bindHud } from './ui/hud.mjs';
import { renderGuides, bindGuides } from './ui/guides.mjs';

const root = document.querySelector('#outpost');
const search = document.querySelector('#siteQuery');
const bar = document.querySelector('#context');
const message = document.querySelector('#message');
const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = text => String(text ?? '').replace(/[&<>"']/g, ch => entities[ch]);
const art = key => 'art/' + encodeURIComponent(key) + '.svg';
const link = (path, label, style = 'btn') =>
  `<a class="${esc(style)}" href="#${esc(path)}">${esc(label)}</a>`;

let timer, searchTimer, request = 0;
let renderer;
const position = new Map();
let activeEntry, clickedLink;
history.scrollRestoration = 'manual';

function notify(label) {
  clearTimeout(timer);
  message.textContent = label;
  timer = setTimeout(() => { message.textContent = ''; }, 4800);
}

function save(name, value) {
  const mime = { type: 'application/json' };
  let file = new Blob([JSON.stringify(value, null, 2) + '\n'], mime);
  if (file.size > 2 * 1024 * 1024) file = new Blob([JSON.stringify(value)], mime);
  const href = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = href;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(href), 30000);
}

function go(path) {
  if (location.hash === '#' + path) return navigate();
  location.hash = path;
}

// The catalog and UI are from the same verified build. No gateway is contacted.
const publishedCatalog = {"mode":"catalog","community":false,"catalog":{"client":{"notes":"The Web Client runs in your browser through a local gateway and uses your own game files.","version":"0.7.0-preview.1"},"collections":[{"art":"dusk","by":"Outpost contributors","description":"Track health and action by the numbers on the ground. Add more precise target distances, a compass beside the radar, or both.","id":"pilots-field-kit","revisions":[{"notes":"Numeric Vitals is included. Choose Precision Target and Radar Compass independently.","optional":[{"project":"precision-target","version":"1.0.0"},{"project":"radar-compass","version":"1.0.0"}],"publishedAt":"2026-12-30T12:03:19.000Z","required":[{"project":"numeric-vitals","version":"1.0.0"}],"revision":1}],"title":"Field Kit"},{"art":"canopy","by":"Outpost contributors","description":"Find your bearings on the ground with a compass beside the radar. Add Precision Target to judge the last few meters as you approach.","id":"pathfinder","revisions":[{"notes":"Radar Compass follows the camera. The optional target display adds close-range detail and a percentage for visible target health.","optional":[{"project":"precision-target","version":"1.0.0"}],"publishedAt":"2026-12-30T12:03:19.000Z","required":[{"project":"radar-compass","version":"1.0.0"}],"revision":1}],"title":"Pathfinder"}],"features":[{"art":"dock","by":"Old Flurry Development Team","delivery":{"bytes":503092357,"client":"https://github.com/edgewoodnm/SWG-Old-Flurry-Assets/releases/tag/v1.0.87","galaxy":"Old Flurry Live","kit":"d0996909896ddf5542f1d34ff33abd7d4c024f27","launcher":"https://swgoldflurry.com/getting-started#download-launcher","sha256":"6084c72053cd64f6f7b59aaade3796ef4c593e3880a006eba271e5afb7dac1ed","version":"1.0.87"},"description":"A source project for a single-pilot ship with a walkable interior. The Old Flurry Noncommercial Fan Art License 1.0 prohibits direct and indirect monetization. Keep the original notice, credit and terms when redistributing covered work, and identify any changes. Third-party rights remain separate.","id":"razor-crest-pob","requirement":"Use the official Old Flurry launcher to install the client files for Old Flurry Live. If you host a galaxy at home, install the server kit and provide matching client files with support for pilot-only boarding. Check with your galaxy operator to see whether the ship is available.","source":"https://github.com/edgewoodnm/razor-crest-pob","title":"Razor Crest POB"}],"projects":[{"art":"copper","by":"Outpost contributors","description":"Check your health and action on the ground HUD. Each readout shows the current value, maximum and percentage remaining.","id":"numeric-vitals","license":"You may use, modify and share this original HUD manifest with credit to Outpost contributors. This permission covers only the manifest.","releases":[{"manifest":{"capability":"web.hud/1","features":["vitals"],"id":"numeric-vitals","requires":{},"version":"1.0.0"},"notes":"Shows your own health and action so you can check both at a glance.","publishedAt":"2026-12-30T12:03:19.000Z"}],"title":"Numeric Vitals"},{"art":"ice","by":"Outpost contributors","description":"See the distance to your active ground target in tenths of a meter at close range. Check its remaining health as a percentage when visible.","id":"precision-target","license":"You may use, modify and share this original HUD manifest with credit to Outpost contributors. This permission covers only the manifest.","releases":[{"manifest":{"capability":"web.hud/1","features":["precision-target"],"id":"precision-target","requires":{},"version":"1.0.0"},"notes":"Uses the health information already visible for the selected target.","publishedAt":"2026-12-30T12:03:19.000Z"}],"title":"Precision Target"},{"art":"amber","by":"Outpost contributors","description":"See which way the camera points on the ground. The compass direction and bearing in degrees sit beside the radar range.","id":"radar-compass","license":"You may use, modify and share this original HUD manifest with credit to Outpost contributors. This permission covers only the manifest.","releases":[{"manifest":{"capability":"web.hud/1","features":["radar-compass"],"id":"radar-compass","requires":{},"version":"1.0.0"},"notes":"The bearing follows the camera as you turn the view.","publishedAt":"2026-12-30T12:03:19.000Z"}],"title":"Radar Compass"}],"publishedAt":"2026-12-31T07:16:05.537Z","schema":1,"sequence":2},"profiles":[],"selected":"","localIds":[],"localCollectionIds":[],"saved":[],"following":[],"seen":{"projects":[],"collections":[]},"clientVersion":"0.7.0-preview.1","feed":{"configured":true,"status":"current","checkedAt":null},"boot":{"active":null,"pending":null,"previous":null,"mode":"none","available":false,"reason":"Open JAFFM Outpost in the local Web Client to apply a profile."},"updates":{"client":null,"mods":[],"collections":[],"newMods":["numeric-vitals","precision-target","radar-compass"],"newCollections":["pilots-field-kit","pathfinder"]}};
async function exchange(change) {
  if (change) throw new Error('Open Mods in your local Web Client to change a profile.');
  const state = structuredClone(publishedCatalog);
  // An informational comparison, never an installable release or a change to the signed feed.
  state.catalog = {...state.catalog, previews:[{"id":"hd-remaster","title":"Akilleez HD Remaster","by":"Akilleez","art":"dusk","description":"See the work in progress in these paired screenshots. This demonstration is separate from the signed registry. No remaster files are available for installation.","approximateGB":80,"format":"tre"}]};
  state.localShip = {"id":"razor-crest-pob","kit":"d0996909896ddf5542f1d34ff33abd7d4c024f27","props":false,"models":{"near":"ship-near.json","far":"ship-far.json","cabin":"ship-cabin.json"},"materials":[{"name":"collar","map":"ship-0.dds","texture":"collar.dds","emission":[0,0,0],"specular":[0.5299199819564819,0.5299199819564819,0.5299199819564819],"power":30,"additive":false},{"name":"console","map":"ship-1.dds","texture":"console.dds","emission":[0,0,0],"specular":[0.5299199819564819,0.5299199819564819,0.5299199819564819],"power":30,"additive":false},{"name":"hull","map":"ship-2.dds","texture":"hull.dds","emission":[0,0,0],"specular":[0.5299199819564819,0.5299199819564819,0.5299199819564819],"power":30,"additive":false},{"name":"interior","map":"ship-3.dds","texture":"interior.dds","emission":[0,0,0],"specular":[0.5299199819564819,0.5299199819564819,0.5299199819564819],"power":30,"additive":false},{"name":"light_amber","map":"ship-1.dds","texture":"console.dds","emission":[0.5154901742935181,0.34078431129455566,0.0927450954914093],"specular":[0.5299199819564819,0.5299199819564819,0.5299199819564819],"power":30,"additive":false},{"name":"light_amber_signals","map":"ship-3.dds","texture":"interior.dds","emission":[0.699999988079071,0.2800000011920929,0.05000000074505806],"specular":[0.5299199819564819,0.5299199819564819,0.5299199819564819],"power":30,"additive":false},{"name":"light_green","map":"ship-1.dds","texture":"console.dds","emission":[0.2652941048145294,0.4270588159561157,0.20058824121952057],"specular":[0.5299199819564819,0.5299199819564819,0.5299199819564819],"power":30,"additive":false},{"name":"light_red","map":"ship-1.dds","texture":"console.dds","emission":[0.43568626046180725,0.13372549414634705,0.09058823436498642],"specular":[0.5299199819564819,0.5299199819564819,0.5299199819564819],"power":30,"additive":false},{"name":"light_warm_white","map":"ship-1.dds","texture":"console.dds","emission":[0.5349019765853882,0.476666659116745,0.3601960837841034],"specular":[0.5299199819564819,0.5299199819564819,0.5299199819564819],"power":30,"additive":false},{"name":"light_warm_work_lights","map":"ship-3.dds","texture":"interior.dds","emission":[0.7200000286102295,0.46000000834465027,0.20000000298023224],"specular":[0.5299199819564819,0.5299199819564819,0.5299199819564819],"power":30,"additive":false},{"name":"recess","map":"ship-4.dds","texture":"recess.dds","emission":[0,0,0],"specular":[0.5299199819564819,0.5299199819564819,0.5299199819564819],"power":30,"additive":false}],"floor":[[2.25,0,-6,0,0,-6,0,0,-2.4000000953674316],[2.25,0,-6,0,0,-2.4000000953674316,2.25,0,-2.4000000953674316],[0,0,-6,-2.25,0,-6,-2.25,0,-2.4000000953674316],[0,0,-6,-2.25,0,-2.4000000953674316,0,0,-2.4000000953674316],[2.25,0,-2.4000000953674316,0,0,-2.4000000953674316,0,0.800000011920929,1.940000057220459],[2.25,0,-2.4000000953674316,0,0.800000011920929,1.940000057220459,2.25,0.800000011920929,1.940000057220459],[0,0,-2.4000000953674316,-2.25,0,-2.4000000953674316,-2.25,0,1.940000057220459],[0,0,-2.4000000953674316,-2.25,0,1.940000057220459,0,0,1.940000057220459],[2.25,0.800000011920929,1.940000057220459,0,0.800000011920929,1.940000057220459,-1.100000023841858,0.800000011920929,6],[2.25,0.800000011920929,1.940000057220459,-1.100000023841858,0.800000011920929,6,2.25,0.800000011920929,6],[0,0.800000011920929,1.940000057220459,-2.25,0.800000011920929,1.940000057220459,-2.25,0.800000011920929,6],[0,0.800000011920929,1.940000057220459,-2.25,0.800000011920929,6,-1.100000023841858,0.800000011920929,6]],"boxes":[[2.059999942779541,-0.20000000298023224,-6.130000114440918,2.4200000762939453,3.2300000190734863,6.099999904632568],[-2.4200000762939453,-0.20000000298023224,-6.130000114440918,-2.059999942779541,3.2300000190734863,6.099999904632568],[-2.119999885559082,-0.20000000298023224,-6.139999866485596,2.119999885559082,3.4000000953674316,-5.809999942779541],[-2.240000009536743,-0.05000000074505806,-5,-1.7000000476837158,1.7300000190734863,-4.099999904632568],[-0.07000000029802322,-0.029999999329447746,-2.299999952316284,0.07000000029802322,1.6799999475479126,1.9800000190734863],[-2.2200000286102295,-0.029999999329447746,1.9199999570846558,0.019999999552965164,1.7000000476837158,2.0299999713897705],[-2.2200000286102295,0.7699999809265137,4.550000190734863,2.2200000286102295,2.0999999046325684,6.119999885559082],[0.7900000214576721,0.7799999713897705,3.9200000762939453,1.809999942779541,1.7599999904632568,4.639999866485596],[-1.809999942779541,0.7799999713897705,3.9200000762939453,-0.7900000214576721,1.7599999904632568,4.639999866485596]],"lights":[{"kind":"ambient","diffuse":[0.375,0.39500001072883606,0.41999998688697815],"specular":[0,0,0]},{"kind":"parallel","diffuse":[0.4449999928474426,0.42500001192092896,0.4050000011920929],"specular":[0,0,0],"direction":[0.7780289649963379,0.31286394596099854,-0.5447817444801331]},{"kind":"parallel","diffuse":[0.5199999809265137,0.5649999976158142,0.6050000190734863],"specular":[0,0,0],"direction":[-0.7428483963012695,-0.572875440120697,-0.34639590978622437]},{"kind":"parallel","diffuse":[0.5149999856948853,0.5,0.47999998927116394],"specular":[0.2750000059604645,0.25999999046325684,0.24500000476837158],"direction":[0.058647520840168,0.7397290468215942,0.6703442335128784]},{"kind":"point","diffuse":[0.3199999928474426,0.2800000011920929,0.23999999463558197],"specular":[0,0,0],"position":[0,3.1700000762939453,-3.700000047683716],"attenuation":[1,0.3499999940395355,0.20000000298023224]},{"kind":"point","diffuse":[0.3199999928474426,0.2800000011920929,0.23999999463558197],"specular":[0,0,0],"position":[0,3.1700000762939453,0.4000000059604645],"attenuation":[1,0.3499999940395355,0.20000000298023224]},{"kind":"point","diffuse":[0.3199999928474426,0.2800000011920929,0.23999999463558197],"specular":[0.17000000178813934,0.15000000596046448,0.12999999523162842],"position":[0,3.1700000762939453,3.299999952316284],"attenuation":[1,0.3499999940395355,0.20000000298023224]}],"posters":{"hull":"ship-hull.webp","cabin":"ship-cabin.webp"}};
  state.localPreviews = [{"id":"hd-remaster","subjects":[{"id":"nose","title":"Aft panel · Yavin IV","kind":"scene","original":"nose-original.jpg","hd":"nose-remaster.jpg","poster":"nose-remaster.jpg","frame":[2,93,1390,732],"note":"The HD version reinterprets the round marking and sharpens the panel edges. The original has reduced effects. HD uses all 31 archives. The two characters stood together in first person. Moving objects and perspective can differ.","hdOffsetY":48},{"id":"tracks","title":"Sandcrawler · Tatooine","kind":"scene","original":"tracks-original.jpg","hd":"tracks-remaster.jpg","poster":"tracks-remaster.jpg","frame":[2,93,1390,776],"note":"Look at the tread links and access panels. The original has reduced effects. HD uses all 31 archives. The two characters stood together in first person. Moving objects and perspective can differ.","hdOffsetY":4},{"id":"stone-watch","title":"Sacred ground · Naboo","kind":"scene","original":"stone-watch-original.jpg","hd":"stone-watch-remaster.jpg","poster":"stone-watch-remaster.jpg","frame":[2,93,1390,777],"note":"The stone blocks and swamp floor are visible through the foliage. The original has reduced effects. HD uses all 31 archives. The two characters stood together in first person. Moving objects and perspective can differ.","hdOffsetY":3},{"id":"plaza","title":"Fountain · Theed","kind":"scene","original":"plaza-original.jpg","hd":"plaza-remaster.jpg","poster":"plaza-remaster.jpg","frame":[2,93,1390,765],"note":"The water spray comes from enabling effects. Compare the stonework along the rim. The original has reduced effects. HD uses all 31 archives. The two characters stood together in first person. Moving objects and perspective can differ.","hdOffsetY":15},{"id":"starfighter","title":"Starfighter · Yavin IV","kind":"scene","original":"starfighter-original.jpg","hd":"starfighter-remaster.jpg","poster":"starfighter-remaster.jpg","frame":[2,93,1390,768],"note":"Look at the engine rims and the panels between them. The original has reduced effects. HD uses all 31 archives. The two characters stood together in first person. Moving objects and perspective can differ.","hdOffsetY":12}]}];
  return state;
}

class UnconfirmedChange extends Error {}
let changes = Promise.resolve();
let writeGeneration = 0, needsRefresh = false;
function queue(operation) {
  const next = changes.then(operation);
  changes = next.catch(() => {});
  return next;
}

async function readLibrary() {
  ctx.state = await exchange();
  needsRefresh = false;
  navigation();
  return ctx.state;
}

function refresh() {
  return queue(readLibrary);
}

function mutate(action, payload = {}) {
  if (ctx.state.mode !== 'local') return Promise.reject(new Error('Open Mods on your local Web Client first.'));
  if (needsRefresh) return Promise.reject(new Error('Change unconfirmed. Refresh the library before making another change.'));
  const generation = writeGeneration;
  const profile = ['profile', 'stage'].includes(action) && payload.profile;
  const submission = profile ? { ...payload, profile: structuredClone(profile) } : payload;
  return queue(async () => {
    if (generation !== writeGeneration) throw new Error('Skipped a queued change. Check your library before trying again.');
    let detail = '';
    try {
      ctx.state = await exchange({ action, payload: submission });
      // A user can leave review and edit a newer draft before this save returns.
      if (profile && ctx.draft === profile && JSON.stringify(profile) === JSON.stringify(submission.profile)) ctx.draft = null;
      navigation();
      return ctx.state;
    } catch (error) {
      if (!(error instanceof UnconfirmedChange)) throw error;
      if (error.message) detail = error.message + ' ';
      needsRefresh = true;
    }
    // A lost response can follow a successful write. Never replay it or any
    // changes queued against the old revision, especially bookmark toggles.
    writeGeneration++;
    try {
      await readLibrary();
    } catch {
      navigation();
      throw new Error(detail + 'Change unconfirmed. Reconnect and refresh the library to check what was saved.');
    }
    refreshLibrary();
    throw new Error(detail + 'Change unconfirmed. The library was refreshed. Check what was saved before trying again.');
  });
}

function review(profile) {
  if (ctx.draft && JSON.stringify(ctx.draft) !== JSON.stringify(profile) &&
      !window.confirm('Replace your unsaved setup draft? Cancel to keep it for review.')) return;
  ctx.draft = structuredClone(profile);
  return go('review');
}

const ctx = {
  root, esc, art, icon, link, go, save, notify, mutate, refresh, render, review, redrawListings,
  state: null, query: '', route: '', draft: null, card: (kind, entry) => card(ctx, kind, entry),
};

const groups = [
  ['discover', ['discover', 'project', 'preview', 'feature', 'new', 'trending']],
  ['collections', ['collections', 'collection', 'open']],
  ['library', ['library', 'share', 'review', 'updates', 'registries']],
  ['galaxies', ['galaxies']],
  ['tools', ['tools', 'studio', 'compose', 'palette', 'accent', 'import', 'guides', 'hud', 'interfaces', 'typography', 'adapters', 'definitions', 'release', 'extensions', 'decorations']],
];

function navigation() {
  const first = ctx.route.split('/')[0];
  const active = groups.find(([, keys]) => keys.includes(first))?.[0];
  document.querySelectorAll('.nav a').forEach(a => {
    const here = a.hash === '#' + active;
    if (here) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
    a.classList.toggle('active', here);
  });
  const { mode, boot, updates } = ctx.state;
  const count = n => n ? `<span class="count">${n}</span>` : '';
  const pending = boot.changed ? '<a href="#library" class="return">Next launch</a>' : '';
  const total = updates.mods.length + updates.collections.length + Number(!!updates.client) +
    (ctx.shelf?.changes.size ?? 0);
  const mine = mode === 'local';
  const fresh = mine ? updates.newMods.length + updates.newCollections.length : ctx.shelf?.fresh.size ?? 0;
  const shortcuts = document.querySelector('.headerRight');
  shortcuts.hidden = !mine && !ctx.shelf;
  const saved = shortcuts.querySelector('a[href="#library/saved"]');
  if (saved) {
    saved.title = (mine ? 'Saved in your library · ' : 'Saved in this browser · ') + ctx.state.saved.length;
    saved.setAttribute('aria-label', saved.title);
    saved.classList.toggle('has-saved', !!ctx.state.saved.length);
  }
  bar.innerHTML = (mine ?
    `<a class="return" href="/">${icon('back')} Web Client</a><span class="sep"></span>
      <span class="mode">${boot.mode === 'multi' ? 'Web Multi' : boot.mode === 'solo' ? 'Web Solo' : 'Library'}</span>${pending}
      ${ctx.draft && first !== 'review' ? `<a class="return" href="#review">Resume draft</a>
        <button class="smallbtn soft" type="button" data-discard-draft>Discard draft</button>` : ''}
      ${needsRefresh ? '<button type="button" class="smallbtn" data-reconcile>Refresh library</button>' : ''}` :
    `<a class="eyebrow" href="registry/index.html" title="Review publisher, requirements and files">${icon('globe')} SWG Source · Registry 2</a>`) +
    `<nav class="right" aria-label="Activity">
      ${ctx.state.community || ctx.state.communityURL ? `<a href="#trending">${icon('star')} Trending</a>` : ''}
      <a href="#new">${icon('spark')} New mods ${count(fresh)}</a>
      <a href="#updates">${icon('refresh')} Updates ${count(total)}</a>
      ${mine && ctx.state.registries?.length ? `<a href="#registries">${icon('layers')} Registries</a>` : ''}
      <a class="mode" href="#guides">${icon('book')} Guides</a>
    </nav>`;
  for (const a of bar.querySelectorAll('a[href^="#"]'))
    if (a.hash === '#' + first) a.setAttribute('aria-current', 'page');
}

bar.addEventListener('click', async event => {
  if (event.target.closest('[data-discard-draft]') && window.confirm('Discard this unsaved setup draft?')) {
    ctx.draft = null;
    navigation();
    notify('Draft discarded.');
  }
  const button = event.target.closest('[data-reconcile]');
  if (!button) return;
  button.disabled = true;
  try {
    await refresh();
    refreshLibrary();
    notify('Library refreshed. Check what was saved before trying again.');
  } catch (error) {
    button.disabled = false;
    notify(error.message);
  }
});

const views = new Map();
function group(paths, draw, bind) {
  for (const key of paths.split(' ')) views.set(key, [draw, bind]);
}
group('discover project feature preview galaxies', renderCatalog, bindCatalog);
group('trending', renderTrending, bindTrending);
group('collections collection', renderCollections, bindCollections);
group('share open', renderShare, bindShare);
group('compose', renderCompose, bindCompose);
group('library review', renderLibrary, bindLibrary);
group('new updates', renderUpdates, bindUpdates);
group('registries', renderRegistries, bindRegistries);
group('tools studio import', renderStudio, bindStudio);
group('hud', renderHud, bindHud);
group('interfaces', renderInterfaces, bindInterfaces);
group('typography', renderTypography, bindTypography);
group('adapters', renderAdapterEditor, bindAdapterEditor);
group('definitions', renderDefinitionsEditor, bindDefinitionsEditor);
group('release', renderReleaseEditor, bindReleaseEditor);
group('extensions', renderExtensions, bindExtensions);
group('decorations', renderDecorationEditor, bindDecorationEditor);
group('guides', renderGuides, bindGuides);
group('palette', renderPalette, bindPalette);
group('accent', renderAccent, bindAccent);

const tools = new Map([
  ['texture', 'Texture'], ['painting', 'Painting'], ['iff', 'Iff'],
  ['table', 'Table'], ['stf', 'Stf'], ['tre', 'Tre'],
]);
const styleLoads = new Map();
async function toolPage(id) {
  const name = tools.get(id);
  if (!name) return;
  if (!styleLoads.has(id)) {
    const sheet = document.createElement('link');
    sheet.rel = 'stylesheet';
    sheet.href = 'tools/' + id + '.css';
    styleLoads.set(id, new Promise((resolve, reject) => {
      sheet.onload = resolve;
      sheet.onerror = () => {
        sheet.remove();
        styleLoads.delete(id);
        reject(new Error('Cannot load tool styles.'));
      };
    }));
    document.head.append(sheet);
  }
  const [module] = await Promise.all([import('./tools/' + id + '.mjs'), styleLoads.get(id)]);
  return [module['render' + name], module['bind' + name]];
}

let releaseView;
function render() {
  if (!renderer) return;
  if (typeof releaseView === 'function') releaseView();
  releaseView = null;
  const [draw, bind] = renderer;
  root.innerHTML = draw(ctx);
  releaseView = bind?.(ctx);
  const title = ctx.route === 'discover' && !ctx.query ? 'Discover' : root.querySelector('h1')?.textContent;
  document.title = (title || 'Mods') + ' · JAFFM Outpost · Preview · Demo · Testing';
}

function report(error, startup = false) {
  renderer = null;
  root.innerHTML = `<section class="box">
    <h1>Couldn’t open this page</h1><p class="wrap">${esc(error.message)}</p>
    <div class="actions"><button class="btn primary" id="retry">Try again</button>${link('discover','Browse mods')}</div>
    </section>`;
  root.querySelector('#retry').onclick = () => startup ? location.reload() : navigate();
  root.querySelector('a').onclick = event => {
    event.preventDefault();
    if (!startup) return go('discover');
    history.replaceState(history.state, '', '#discover');
    location.reload();
  };
  root.focus({ preventScroll: true });
}

// Remember the activated link even in browsers that do not focus it on click.
root.addEventListener('click', event => {
  clickedLink = event.target.closest('a[href^="#"]');
}, true);

function rememberView(link) {
  const control = link?.isConnected ? link : document.activeElement;
  const inside = control && root.contains(control) && control !== root;
  const card = inside && control.closest('[data-listing]');
  const listing = card ? card.dataset.listing : '';
  const attribute = inside && ['id', 'href', 'data-bookmark', 'data-follow', 'data-catalog-category',
    'data-catalog-slide', 'data-catalog-order', 'data-catalog-saved', 'data-vote'].find(name => control.hasAttribute(name));
  const focus = attribute ? `[${attribute}="${CSS.escape(control.getAttribute(attribute))}"]` :
    card && control.matches('.catalog-license summary') ? '.catalog-license summary' : '';
  const open = [...root.querySelectorAll('[data-listing] .catalog-license[open]')]
    .map(node => node.closest('[data-listing]').dataset.listing);
  return { top: window.scrollY, focus, listing, open,
    limit: root.querySelectorAll('#catalog .cards > [data-listing]').length };
}

function restoreView(view) {
  const card = id => root.querySelector(`[data-listing="${CSS.escape(id)}"]`);
  for (const id of view.open) {
    const details = card(id)?.querySelector('.catalog-license');
    if (details) details.open = true;
  }
  const scope = view.listing ? card(view.listing) : root;
  const target = (view.focus && scope?.querySelector(view.focus)) || (view.listing && scope?.querySelector('h3 a'));
  if (target) target.focus({ preventScroll: true });
  return target;
}

// Live counts can move a card beyond the first page. Let Discover include it
// in the new batch before restoring its disclosure and keyboard focus.
function redrawListings(draw = render) {
  const view = rememberView();
  ctx.restoreView = view;
  try { draw(); } finally { ctx.restoreView = null; }
  const target = restoreView(view);
  if (target && view.listing) target.scrollIntoView({ block: 'nearest' });
}

async function navigate(event) {
  const epoch = ++request;
  clearTimeout(searchTimer);
  let entry = history.state?.outpostEntry;
  if (!entry || (event?.type === 'hashchange' && entry === activeEntry)) {
    entry = performance.timeOrigin + '-' + epoch;
    history.replaceState({ ...history.state, outpostEntry: entry }, '');
  }
  const previous = entry !== activeEntry && position.get(entry);
  if (activeEntry && entry !== activeEntry) {
    position.set(activeEntry, rememberView(clickedLink));
    if (position.size > 100) position.delete(position.keys().next().value);
  }
  clickedLink = null;
  const path = location.hash.slice(1) || 'discover';
  const [routeName, query] = path.split('?');
  let route = routeName || 'discover';
  // Resolve the browser library's starting tab once. Saving from Following
  // must not switch tabs, including when another tab changes the library.
  if (route === 'library' && ctx.shelf) {
    route = !ctx.state.saved.length && ctx.state.following.length ? 'library/following' : 'library/saved';
    history.replaceState(history.state, '', '#' + route + (query ? '?' + query : ''));
  }
  const [key, part] = route.split('/');
  try {
    const next = key === 'tools' && part ? await toolPage(part) : views.get(key);
    if (epoch !== request) return;
    ctx.route = route;
    ctx.query = new URLSearchParams(query).get('q')?.slice(0,110) || '';
    const typing = !previous && document.activeElement === search && key === 'discover';
    if (!typing) search.value = ctx.query;
    renderer = next ?? [() => `<div class="box"><h1>Page unavailable</h1>${link('discover','Browse mods')}</div>`];
    navigation();
    activeEntry = entry;
    ctx.restoreView = previous;
    try { render(); } finally { ctx.restoreView = null; }
    const target = previous && restoreView(previous);
    if (!typing && !target) root.focus({ preventScroll: true });
    window.scrollTo(0, previous?.top || 0);
  } catch (e) {
    if (epoch !== request) return;
    activeEntry = entry;
    ctx.route = route;
    report(e);
  }
}

function find() {
  clearTimeout(searchTimer);
  const value = search.value.trim();
  const params = new URLSearchParams();
  if (value) params.set('q', value);
  if (ctx.route === 'discover') {
    const current = new URLSearchParams(location.hash.split('?')[1]);
    for (const key of ['category', 'sort', 'saved']) if (current.has(key)) params.set(key, current.get(key));
  }
  const path = 'discover' + (params.size ? '?' + params.toString() : '');
  if (ctx.route === 'discover') {
    history.replaceState(history.state, '', '#' + path);
    navigate();
  } else go(path);
}

document.querySelector('#searchForm').onsubmit = event => {
  event.preventDefault();
  find();
  search.blur();
  root.focus({ preventScroll: true });
};
search.oninput = () => {
  clearTimeout(searchTimer);
  if (ctx.route === 'discover') searchTimer = setTimeout(find, 180);
};
document.addEventListener('keydown', event => {
  if ((event.key === '/' || event.code === 'Slash') && event.altKey && !event.metaKey && !event.ctrlKey &&
    !event.target.closest('input,textarea,select,[contenteditable],dialog')) {
    event.preventDefault();
    search.focus();
    search.select();
  }
});
document.querySelector('#skip').onclick = e => { e.preventDefault(); root.focus(); };

function shelfControls(action, key) {
  return [...root.querySelectorAll('button[data-' + action + ']')].filter(item => item.dataset[action] === key);
}

function refreshLibrary(action) {
  // Local mutations have already updated the header. Keep open file pickers,
  // verification results and editors intact when only a button has changed.
  if (ctx.shelf) navigation();
  const route = ctx.route.split('/')[0];
  const savedOnly = root.querySelector('[data-catalog-saved]')?.checked;
  const rebuild = ['library/saved', 'library/following'].includes(ctx.route) ||
    (ctx.shelf && (route === 'updates' || (route === 'new' && !action))) ||
    (route === 'discover' && savedOnly && action !== 'follow');
  if (!rebuild) {
    // A local save can finish after the player has switched to Profiles.
    if (route === 'library') {
      for (const [tab, label] of [['saved', 'Saved'], ['following', 'Following']]) {
        const link = root.querySelector('.lib-tabs [href="#library/' + tab + '"]');
        if (link) link.textContent = label + ' · ' + ctx.state[tab].length;
      }
    }
    refreshShelfButtons(ctx);
    return;
  }
  const focused = document.activeElement;
  const inside = root.contains(focused);
  if (route === 'discover') redrawListings();
  else render();
  if (inside && !focused.closest('.lib-followed')) {
    const field = focused.hasAttribute('data-follow') ? 'follow' : 'bookmark';
    const key = focused.dataset[field];
    const next = key && shelfControls(field, key).find(item =>
      item.classList.contains('tool') === focused.classList.contains('tool'));
    (next || root.querySelector('.lib-tabs [aria-current], [data-update-check], [data-catalog-saved], [data-catalog-order]') || root)
      .focus({ preventScroll: true });
  }
}

function changeBrowserShelf(button) {
  const { shelf } = ctx;
  const { follow, bookmark, acknowledge, transfer } = button.dataset;
  const row = button.closest('.lib-followed article');
  const index = row ? [...root.querySelectorAll('.lib-followed article')].indexOf(row) : -1;
  let notice;
  if (transfer) {
    shelf.transfer(transfer);
    notice = 'Following the release in this browser.';
  } else if (acknowledge) {
    shelf.acknowledge(acknowledge);
    notice = 'Marked as read.';
  } else if (button.hasAttribute('data-browser-seen')) {
    shelf.markSeen();
    notice = 'Marked as seen. The listings are still here.';
  } else {
    const on = button.getAttribute('aria-pressed') !== 'true';
    shelf.set(follow || bookmark, !!follow, on);
    notice = follow ? on ? 'Following in this browser.' : 'No longer following.'
      : on ? 'Saved in this browser.' : 'Removed from saved.';
  }
  refreshLibrary(follow ? 'follow' : bookmark ? 'bookmark' : undefined);
  if (index >= 0) {
    const unread = root.querySelectorAll('.lib-followed [data-acknowledge]');
    const next = unread[Math.min(index, unread.length - 1)] ||
      root.querySelector('.lib-followed a[href="#library/following"]');
    next?.focus();
    notice += unread.length ? ` ${unread.length} unread.` : ' No unread updates.';
  }
  if (shelf.temporary) notice += ' Browser storage is unavailable. Changes last until reload.';
  notify(notice);
}

const pendingShelf = new Set();
root.addEventListener('click', async e => {
  if (e.target.closest('[data-refresh-shelf]')) return location.reload();
  const button = e.target.closest('button[data-follow],button[data-bookmark],button[data-acknowledge],button[data-browser-seen],button[data-transfer]');
  if (!button || button.disabled) return;
  if (ctx.shelf) {
    try { changeBrowserShelf(button); } catch (error) { notify(error.message); }
    return;
  }
  // The local gateway toggles a flag. Lock duplicate hero and card controls
  // together and guard against a redraw while that toggle is in flight.
  const follow = !!button.dataset.follow;
  const action = follow ? 'follow' : 'bookmark';
  const key = button.dataset[action];
  const pending = action + '/' + key;
  if (!key || pendingShelf.has(pending)) return;
  pendingShelf.add(pending);
  const controls = shelfControls(action, key);
  for (const item of controls) item.setAttribute('aria-disabled', 'true');
  try {
    await mutate(action, { key });
    refreshLibrary(action);
    const on = ctx.state[follow ? 'following' : 'saved'].includes(key);
    notify(follow ? on ? 'Following in this library' : 'No longer following' : on ? 'Saved in your library' : 'Removed from saved');
  } catch (error) {
    notify(error.message);
  } finally {
    pendingShelf.delete(pending);
    for (const item of controls) item.removeAttribute('aria-disabled');
  }
});

try {
  ctx.state = await exchange();
  if (ctx.state.mode === 'catalog') ctx.shelf = await createBrowserShelf(ctx.state, refreshLibrary);
  bindCommunity(ctx);
  // Only the listing signals and rankings depend on this optional request.
  void initCommunity(ctx);
  window.addEventListener('hashchange', navigate);
  window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
  await navigate();
} catch (e) { report(e, true); }

import { initCommunity, renderTrending, bindTrending, bindCommunity } from './ui/community.mjs';
import { icon } from './icons.mjs';
import { bindResidencePosters } from './ui/residence.mjs';
import { renderCatalog, bindCatalog, card } from './ui/catalog.mjs';
import { renderCollections, bindCollections } from './ui/collections.mjs';
import { renderCompose, bindCompose } from './ui/compose.mjs';
import { renderShare, bindShare } from './ui/share.mjs';
import { renderUpdates, bindUpdates } from './ui/updates.mjs';
import { renderRegistries, bindRegistries, registryStatus } from './ui/registries.mjs';
import { openRegistry } from './registry/live.mjs';
import { siteState } from './ui/showcase.mjs';
import { renderStart, bindStart } from './ui/start.mjs';
import { renderProposal, bindProposal } from './ui/proposal.mjs';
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
  const isEditor = ['compose','hud','accent','typography','palette','adapters','tools/painting']
    .some(route => ctx.route === route || ctx.route.startsWith(route + '/'));
  if (isEditor && (value?.kind === 'outpost-collection' || Array.isArray(value?.releases))) {
    // Keep only the most recent complete export in memory for local review.
    ctx.authorExport = file.size <= 2 * 1024 * 1024 ? new File([file], name, mime) : null;
    showLastExport();
  }
  const href = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = href;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(href), 30000);
}

function showLastExport() {
  const holder = document.querySelector('#last-export');
  holder.hidden = !ctx.authorExport || !['tools', 'compose', 'hud', 'accent', 'typography', 'palette', 'adapters', 'submit']
    .includes(ctx.route.split('/')[0]);
  if (holder.hidden) return;
  holder.querySelector('strong').textContent = ctx.authorExport.name;
  holder.querySelector('button').onclick = () => {
    ctx.authorExport = null;
    holder.hidden = true;
    holder.querySelector('strong').textContent = '';
    notify('Cleared the last export from this tab. Your saved file is unchanged.');
  };
}

function go(path) {
  if (location.hash === '#' + path) return navigate();
  location.hash = path;
}

// Public Pages never connects to a local game gateway. The signed registry
// and the screenshots in the public demonstration have separate lifecycles.
const mutate = () => Promise.reject(new Error('Open Mods in the local Web Client to change a profile.'));
const refresh = async () => {
  await checkRegistry(true);
  return ctx.state;
};

let publisherSession, requestInFlight, adopting, lastCheck = 0;

function paintRegistryStatus() {
  const state = ctx.registry;
  if (!state) return;
  for (const node of root.querySelectorAll('[data-release-status]')) node.innerHTML = registryStatus(ctx);
  for (const button of root.querySelectorAll('[data-update-check]')) {
    button.disabled = state.checking || !state.canRefresh;
    button.setAttribute('aria-busy',String(state.checking));
  }
  for (const node of document.querySelectorAll('[data-registry-indicator]')) {
    node.dataset.state = state.checking ? 'checking' : state.warning ? 'saved' : state.source;
    node.title = state.warning || (state.checking ? 'Checking for updates' :
      state.source === 'live' ? 'Verified with GitHub' : 'Showing an earlier verified copy');
  }
}

function adoptRelease() {
  if (adopting) return adopting;
  const {release} = publisherSession;
  const state = siteState(release.catalog, release.index.files);
  adopting = createBrowserShelf(state, refreshLibrary).then(shelf => {
    ctx.shelf?.dispose();
    ctx.shelf = shelf;
    ctx.state = state;
    ctx.publishedCatalog = release.catalog;
    ctx.publishedFiles = release.index.files;
    ctx.registry = {...publisherSession};
    document.querySelector('#release-notice').hidden = true;
  }).finally(() => { adopting = null; });
  return adopting;
}

async function checkRegistry(manual = false) {
  if (requestInFlight) return requestInFlight;
  if (!publisherSession.canRefresh) return;
  lastCheck = Date.now();
  ctx.registry.checking = true;
  paintRegistryStatus();
  requestInFlight = (async () => {
    try {
      await publisherSession.refresh();
      const incoming = publisherSession.release.catalog.sequence !== ctx.publishedCatalog.sequence;
      if (!incoming) {
        // Keep references bound to the open release while a file is under review.
        Object.assign(ctx.registry, { source:publisherSession.source,
          checkedAt:publisherSession.checkedAt, warning:publisherSession.warning });
        if (manual) notify(publisherSession.warning || 'You have the latest verified catalog.');
        return;
      }
      // Do not tear down a form, an editor, or a gallery in the middle of a visit.
      // A normal navigation will pick up the newer release.
      // A shared link can point at a feature newer than the bundled catalog.
      // Refresh that missing page without disturbing an already open viewer.
      const [page, id, extra] = ctx.route.split('/');
      const found = page === 'feature' && extra === undefined &&
        root.querySelector('[data-missing-listing]') &&
        publisherSession.release.catalog.features.some(item => item.id === id);
      const quiet = found || ['discover','new','updates','registry','registries','galaxies'].includes(page);
      if (!quiet || root.querySelector('input:focus,textarea:focus,[data-file-index] [disabled]')) {
        document.querySelector('#release-notice').hidden = false;
        return;
      }
      const previous = request;
      await adoptRelease();
      if (previous === request) {
        navigation();
        render();
        notify('New listings are available in catalog ' + ctx.publishedCatalog.sequence + '.');
      }
    } catch {
      ctx.registry.warning = 'The update did not finish. Your current catalog is still available.';
    } finally {
      requestInFlight = null;
      ctx.registry.checking = false;
      paintRegistryStatus();
    }
  })();
  return requestInFlight;
}

function review(profile) {
  if (ctx.draft && JSON.stringify(ctx.draft) !== JSON.stringify(profile) &&
      !window.confirm('Replace your unsaved setup draft? Cancel to keep it for review.')) return;
  ctx.draft = structuredClone(profile);
  return go('review');
}

const ctx = {
  root, esc, art, icon, link, go, save, notify, mutate, refresh, render, review, redrawListings,
  hasPendingRelease: () => publisherSession.release.catalog.sequence !== ctx.publishedCatalog.sequence,
  registry: null, checkRegistry, state: null, query: '', route: '', draft: null, card: (kind, entry) => card(ctx, kind, entry),
};

const groups = [
  ['discover', ['discover', 'project', 'preview', 'feature', 'new', 'trending', 'registry', 'registries', 'start']],
  ['collections', ['collections', 'collection', 'open']],
  ['library', ['library', 'share', 'review', 'updates']],
  ['galaxies', ['galaxies']],
  ['tools', ['tools', 'submit', 'studio', 'compose', 'palette', 'accent', 'import', 'guides', 'hud', 'interfaces', 'typography', 'adapters', 'definitions', 'release', 'extensions', 'decorations']],
];

function navigation() {
  showLastExport();
  const first = ctx.route.split('/')[0];
  const active = groups.find(([, keys]) => keys.includes(first))?.[0];
  document.querySelectorAll('.nav a').forEach(a => {
    const here = a.hash === '#' + active;
    if (here) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
    a.classList.toggle('active', here);
  });
  const { updates } = ctx.state;
  const count = n => n ? `<span class="count">${n}</span>` : '';
  const total = updates.mods.length + updates.collections.length + Number(!!updates.client) +
    (ctx.shelf?.changes.size ?? 0);
  const fresh = ctx.shelf?.fresh.size ?? 0;
  const shortcuts = document.querySelector('.headerRight');
  shortcuts.hidden = !ctx.shelf;
  const saved = shortcuts.querySelector('a[href="#library/saved"]');
  if (saved) {
    saved.title = 'Saved in this browser · ' + ctx.state.saved.length;
    saved.setAttribute('aria-label', saved.title);
    saved.classList.toggle('has-saved', !!ctx.state.saved.length);
  }
  bar.innerHTML = `<a class="eyebrow" href="#registry" data-registry-indicator>
      ${icon('globe')} SWG Source · Registry ${ctx.publishedCatalog.sequence}</a>` +
    `<nav class="right" aria-label="Activity">
      ${ctx.state.community || ctx.state.communityURL ? `<a href="#trending">${icon('star')} Trending</a>` : ''}
      <a href="#new">${icon('spark')} New ${count(fresh)}</a>
      <a href="#updates">${icon('refresh')} Updates ${count(total)}</a>
      <a href="#start">${icon('monitor')} Get started</a>
      <a class="mode" href="#guides">${icon('book')} Guides</a>
    </nav>`;
  for (const a of bar.querySelectorAll('a[href^="#"]'))
    if (a.hash === '#' + first) a.setAttribute('aria-current', 'page');
  paintRegistryStatus();
}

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
group('registry registries', renderRegistries, bindRegistries);
group('start', renderStart, bindStart);
group('submit', renderProposal, bindProposal);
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
  // Cards also appear in What's New, search, charts and saved listings.
  bindResidencePosters(ctx);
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
  if (ctx.route !== route) {
    clearTimeout(timer);
    message.textContent = '';
  }
  const [key, part] = route.split('/');
  try {
    if (publisherSession.release.catalog.sequence !== ctx.publishedCatalog.sequence) await adoptRelease();
    if (epoch !== request) return;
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

root.addEventListener('click', e => {
  if (e.target.closest('[data-refresh-shelf]')) return location.reload();
  const button = e.target.closest('button[data-follow],button[data-bookmark],button[data-acknowledge],button[data-browser-seen],button[data-transfer]');
  if (!button || button.disabled || !ctx.shelf) return;
  try { changeBrowserShelf(button); } catch (error) { notify(error.message); }
});

try {
  publisherSession = await openRegistry();
  await adoptRelease();
  bindCommunity(ctx);
  // Only the listing signals and rankings depend on this optional request.
  void initCommunity(ctx);
  window.addEventListener('hashchange', navigate);
  // Check again on a return visit without reloading an open creator draft.
  const onReturn = () => {
    if (document.visibilityState === 'visible' && Date.now() - lastCheck >= 15 * 60 * 1000)
      void checkRegistry();
  };
  document.addEventListener('visibilitychange', onReturn);
  window.addEventListener('pageshow', event => { if (event.persisted) onReturn(); });
  await navigate();
  void checkRegistry();
} catch (e) { report(e, true); }

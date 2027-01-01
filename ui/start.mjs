import { setViewQuery } from './view-link.mjs';
import { compareVersions } from '../model.mjs';

const client = 'https://github.com/SWG-Source/client-tools';
const registry = 'https://github.com/SWG-Source/mods';
const source = client + '/tree/feature/jaffm-outpost/web-client';
const build = client + '/blob/feature/jaffm-outpost/web-client/native/README.md';
const play = client + '/blob/feature/jaffm-outpost/web-client/docs/PLAYING.md#server-and-sign-in';
const publish = registry + '/blob/outpost-registry/docs/Publishing.md#start-a-separate-galaxy-registry';
const sections = [
  ['start', 'Players', 'user'],
  ['start/operators', 'Galaxy operators', 'globe'],
  ['start/report', 'Report a problem', 'info'],
];
// Only remember the public listing, so Back restores the matching instructions.
const chosen = new WeakMap();

function outside(url, label, style = '') {
  return `<a href="${url}" target="_blank" rel="noopener noreferrer" class="${style}">${label}<span class="start-sr"> (opens in a new tab)</span></a>`;
}

function heading({ route, icon }, title, text) {
  return `<header class="start-head">
    <nav class="start-nav" aria-label="Getting started">
      ${sections.map(([path, label, symbol]) => `<a href="#${path}"${route === path ? ' aria-current="page"' : ''}>
        ${icon(symbol)}${label}</a>`).join('')}
    </nav>
    <h1>${title}</h1><p>${text}</p>
  </header>`;
}

function requestedRelease() {
  return new URLSearchParams(location.hash.split('?')[1]).get('item') || '';
}

function choices(catalog, requested = requestedRelease()) {
  const options = [];
  for (const item of catalog.collections) {
    const version = item.revisions.reduce((a, b) => a.revision > b.revision ? a : b);
    options.push({ item, version, type: 'Collection', number: 'Revision ' + version.revision,
      path: 'collection/' + item.id + '/' + version.revision });
  }
  for (const item of catalog.projects) {
    const release = item.releases.reduce((a, b) =>
      compareVersions(a.manifest.version, b.manifest.version) > 0 ? a : b);
    const version = release.manifest.version;
    options.push({ item, manifest: release.manifest, type: 'Project',
      number: 'v' + version, path: 'project/' + item.id + '/' + version });
  }
  // Show the current version by default, while keeping direct links to an
  // earlier, signed release tied to that exact revision.
  if (requested && !options.some(row => row.path === requested)) {
    const [kind, id, number] = requested.split('/');
    const project = kind === 'project';
    const item = (project ? catalog.projects : catalog.collections).find(row => row.id === id);
    if (item && requested === [kind, id, number].join('/') && (project || kind === 'collection')) {
      const pin = project ? item.releases.find(row => row.manifest.version === number)?.manifest :
        item.revisions.find(row => String(row.revision) === number);
      if (pin) options.unshift(project
        ? { item, manifest: pin, type: 'Project', number: 'v' + number, path: requested }
        : { item, version: pin, type: 'Collection', number: 'Revision ' + number, path: requested });
    }
  }
  return options;
}

function starter(ctx, option) {
  const { esc, icon, art, publishedCatalog } = ctx;
  const { item, version, path, type, number, manifest } = option;
  const indexed = manifest && ctx.publishedFiles?.some(row => row.kind === 'project' &&
    row.id === item.id && row.version === manifest.version);
  const projectAction = manifest?.capability === 'web.painting/1' ? 'Export project with artwork'
    : indexed ? 'Download project JSON' : 'Export from catalog';
  const members = (label, refs) => {
    if (!refs?.length) return '';
    const titles = refs.slice(0, 3).map(ref => {
      const name = publishedCatalog.projects.find(project => project.id === ref.project)?.title ?? ref.project;
      return `<a href="#project/${esc(ref.project)}/${esc(ref.version)}">${esc(name)} v${esc(ref.version)}</a>`;
    });
    if (refs.length > titles.length) titles.push(`+${refs.length - titles.length} more`);
    return `<div><dt>${label}</dt><dd>${titles.join(', ')}</dd></div>`;
  };
  return `<div class="start-art">
      <img src="${esc(art(item.art))}" alt="">
      <span>${icon(version ? 'layers' : 'box')}${type} · ${esc(number)}</span>
    </div>
    <div class="start-card-body">
      <h2>${esc(item.title)}</h2>
      <p>${esc(item.description)}</p>
      ${version ? `<dl class="start-members">${members('Included', version.required)}${members('Optional', version.optional)}</dl>` : ''}
      <a class="btn primary" href="#${esc(path)}">Open ${esc(item.title)} ${icon('arrow')}</a>
      <p class="start-action">${version
        ? `${version.optional.length ? 'Choose your extras, then select' : 'Select'} <strong>Download collection JSON</strong>. The file lists your choices and the exact releases they need.`
        : `Check the author and license, then select <strong>${projectAction}</strong>. Keep the original file for review.`}</p>
    </div>`;
}

function openStep({ esc }, option) {
  if (!option) return `<h3>Find a listing</h3>
    <p>In <strong>Mods</strong>, browse the bundled projects and collections or connect to a publisher in <strong>Registries</strong>.</p>`;
  const label = esc(option.item.title);
  return option.version ? `<h3>Open ${label} in Mods</h3>
    <p>Choose <strong>Collections → Open a collection → Choose file</strong>. Select your JSON and check that revision ${esc(option.version.revision)} and your extras match. Choose <strong>View this revision</strong>, or <strong>Add and preview collection</strong> if it’s new.</p>
    <p>Under <strong>Destination</strong>, pick <strong>New profile</strong> to keep your current setup intact. Choose <strong>Review new profile</strong>.</p>`
    : `<h3>Open ${label} in Mods</h3>
    <p>Choose <strong>Registries → Open a file → Choose file</strong>. Select your JSON and check for ${esc(option.number)}. Choose <strong>View project</strong>, or <strong>Add and view project</strong> if it’s new.</p>
    <p>Check the profile name, then choose <strong>Add to profile</strong> to review the change.</p>`;
}

function prerequisites() {
  return `<details class="start-build">
    <summary>Tools and Solo build commands</summary>
    <p>Follow the ${outside(build + '#toolchain', 'toolchain instructions')} for Linux or Windows with WSL2. You’ll need Git, GNU build tools, Python 3.10+ with libclang, Emscripten 7.0.5 and Node.js 24+.</p>
    <p>Start in a Linux directory outside your SWG installation with no spaces in the path.</p>
    <pre tabindex="0" aria-label="Git checkout and Solo build commands"><code>git clone --branch feature/jaffm-outpost --single-branch --filter=blob:none --sparse https://github.com/SWG-Source/client-tools.git
cd client-tools
git sparse-checkout set web-client
python3 web-client/tools/build_web.py</code></pre>
    <p>Wait for the build to finish. For a Windows checkout or the Multi build, use the ${outside(build, 'full build guide')} with the same Outpost branch.</p>
  </details>`;
}

function players(ctx) {
  const { esc, icon, publishedCatalog } = ctx;
  const requested = requestedRelease();
  const list = choices(publishedCatalog, requested || chosen.get(ctx));
  const exact = list.find(row => row.path === (requested || chosen.get(ctx)));
  const current = exact ??
    list.find(row => row.item.id === 'pilots-field-kit') ?? list[0];
  return `${heading(ctx, 'Play with mods', 'Browse and download here. Your profiles live in Mods inside the Web Client you build on your computer. This public catalog can’t install or apply anything.')}
    <div class="start-grid">
      <aside class="start-side" aria-label="Pick a starting point">
        ${requested && !exact ? '<p class="callout attn" data-start-missing>The linked release isn’t in this catalog. Choose an available release below.</p>' : ''}
        ${current ? `<div class="start-picker">
          <label class="field">Follow along with
            <select id="start-choice">${list.map(row =>
              `<option value="${esc(row.path)}"${row === current ? ' selected' : ''}>${esc(row.item.title)} · ${esc(row.number)}</option>`
            ).join('')}</select>
          </label>
        </div>
        <section class="start-card" data-start-example>${starter(ctx, current)}</section>
        <span class="start-sr" role="status" data-start-status></span>`
        : '<a class="btn" href="#discover">Browse the catalog</a>'}
        <div class="start-related">
          <h3>${icon('globe')} Looking for galaxy content?</h3>
          <p>A new ship needs matching files from the galaxy operator. <a href="#start/operators">Check your galaxy’s setup</a>.</p>
        </div>
      </aside>
      <section class="start-walk" aria-label="Local setup">
        <ol class="start-steps" role="list">
          <li><h3>Build the Web Client</h3>
            <p>You’ll need a patched SWG installation, an account on your galaxy and Chrome or Edge with WebGL 2 and 64-bit WebAssembly support.</p>
            <p>Follow the ${outside(build, 'native build guide')} using the ${outside(source, 'Outpost source')} on branch <code>feature/jaffm-outpost</code>.</p>
            ${prerequisites()}
          </li>
          <li><h3>Start your local gateway</h3>
            <p>For Solo, run <code>npm run web</code> from <code>web-client/</code>. Leave the terminal open and follow the address beside <strong>SWG Web Client</strong>.</p>
            <p>Use <strong>Choose client folder</strong> to select your game installation. Select <strong>Use folder</strong>. When you see <strong>Game files ready</strong>, open <strong>Mods</strong>.</p>
          </li>
          <li data-start-open>${openStep(ctx, current)}</li>
          <li><h3>Apply your profile and restart</h3>
            <p>Resolve any conflicts. Choose <strong>Save and apply on next gateway restart</strong>. <strong>Save profile</strong> alone keeps the setup for later.</p>
            <p>Log out, close every game view, then stop the gateway with <kbd>Ctrl</kbd> + <kbd>C</kbd>. Start the same mode again and reload the start page. Use your operator’s server address and login port to ${outside(play, 'sign in to your galaxy')}.</p>
          </li>
        </ol>
        <div class="start-help">
          <details><summary>Missing a required release?</summary>
            <p>In your local <strong>Mods → Registries</strong>, choose <strong>Connect</strong> beside <strong>SWG Source</strong> and look for <strong>Verified</strong>. Choose <strong>Review</strong> on the exact project version a collection needs. Retry the collection after adding the missing project.</p>
            <p>Connecting checks signed listings and leaves your profile unchanged. <a href="#registry">See the registry</a> or <a href="#guides/Registries">read about other publishers</a>.</p>
          </details>
          <details><summary>Want to switch back?</summary>
            <p>Before restarting, choose <strong>Library → Cancel pending change</strong>. After applying, use <strong>Restore original settings on next restart</strong> in your local Library and restart the gateway again.</p>
          </details>
        </div>
        <div class="start-links"><a href="#guides/Getting-started">${icon('book')} Full player guide</a><a href="#registry">${icon('layers')} Signed registry</a><a href="#submit">${icon('pencil')} Submit your own work</a></div>
      </section>
    </div>`;
}

function operators(ctx) {
  const { publishedCatalog, icon, esc, art } = ctx;
  const ship = publishedCatalog.features.find(row => row.id === 'razor-crest-pob' &&
    row.delivery?.galaxy === 'Old Flurry Live');
  const launcher = ship ? outside(esc(ship.delivery.launcher), 'Old Flurry launcher instructions') : 'Old Flurry launcher instructions';
  return `${heading(ctx, 'Set up a galaxy', 'A registry helps players find releases. Your galaxy decides which shared content is available and supplies the files that make it work.')}
    <div class="start-grid">
      <aside class="start-side" aria-label="Joining a galaxy">
        <section class="start-card">
          <div class="start-art">
            <img src="${esc(art(ship?.art ?? 'dock'))}" alt="">
            <span>${icon('ship')} Joining a galaxy</span>
          </div>
          <div class="start-card-body">
            <h2>Old Flurry Live</h2>
            <p>Follow the ${launcher} to update a separate SWG installation. Close the launcher, choose that folder in a supported Web Client and restart with the operator’s connection settings.</p>
            ${ship?.delivery ? `<p>For ${esc(ship.title)}, choose <strong>Files and setup → Get client files</strong>. Check availability and how to obtain the ship with the operator.</p>
              <a class="btn primary" href="#feature/${esc(ship.id)}">Open ${esc(ship.title)} ${icon('arrow')}</a>` : '<a class="btn primary" href="#galaxies">Browse galaxy projects</a>'}
          </div>
        </section>
        <div class="start-related">
          <h3>${icon('user')} Joining a home server?</h3>
          <p>Ask its operator for the matching release. Use a separate game folder for each galaxy. <a href="#guides/Galaxy-files">Check your client files</a>.</p>
        </div>
      </aside>
      <section class="start-walk">
        <h2>Hosting at home</h2>
        ${publishedCatalog.features.some(row => !row.delivery) ? `<p>For a <strong>Source only</strong> listing, start with the creator’s integration notes. Build and test the client and server changes together before inviting players. <a href="#galaxies">Browse galaxy projects</a>.</p>` : ''}
        <ol class="start-steps" role="list">
          <li><h3>Prepare both halves</h3>
            <p>Choose the approved source and check its license. Build the server kit and matching client patch together from your own game data. Keep the operator package and signing keys private.</p>
            <p><a href="#guides/Galaxy-files">Follow the paired release guide</a></p>
          </li>
          <li><h3>Give players the matching files</h3>
            <p>For Razor Crest, share the player TRE, <code>client.json</code>, setup notes, license and credits. Confirm the galaxy, version and file list’s SHA-256 through a trusted channel. Even the host needs the player update.</p>
            <p>Under <strong>Check your files</strong>, have players verify the archive. After installation in your load order, they can select the file list in local Mods and choose <strong>Check selected game folder</strong> before joining.</p>
          </li>
          <li><h3>Choose how to share listings</h3>
            <p>Players can use bundled projects and local JSON files without subscribing. For signed catalog updates, point them to <a href="#registry">SWG Source</a> or publish a separate registry.</p>
            <p>For your own registry, provide the connection file and confirm the public key fingerprint separately. Players choose <strong>Mods → Registries → Add registry</strong>, compare the fingerprint and select <strong>Trust and add</strong>.</p>
          </li>
        </ol>
        <div class="start-links">${outside(publish, icon('git') + ' Publish a registry')}<a href="#guides/Hosting">${icon('globe')} Host a catalog</a></div>
      </section>
    </div>`;
}

const topics = [
  { key: 'catalog', name: 'Catalog, registry or listing', heading: 'Reply where you saw the preview',
    prompt: 'Include the public project name, release or collection revision and the step where you got stuck. Copy your draft and reply in the original preview thread or community channel.' },
  { key: 'client', name: 'Web Client build or Outpost interface', heading: 'Report on GitHub', url: client + '/issues',
    prompt: 'Include the operating system, browser version, Solo or Multi and the Web Client branch or revision.',
    link: 'Open Web Client issues' },
  { key: 'galaxy', name: 'Galaxy access or server setup', heading: 'Contact your operator',
    prompt: 'Use the private support channel your galaxy operator provides. Confirm which release they support and share only the steps needed to understand the problem.' },
];

function destination(topic, icon) {
  return `<h2>${topic.heading}</h2>
    <p>${topic.prompt}</p>
    ${topic.url ? `<p>Search for an existing issue first. For a new report, sign in and paste only what you’re comfortable making public.</p>
      ${outside(topic.url, icon('git') + ' ' + topic.link, 'btn')}` : ''}`;
}

function report(ctx) {
  const { icon, esc, publishedCatalog } = ctx;
  const requested = requestedRelease();
  const listing = requested && choices(publishedCatalog, requested).find(row => row.path === requested);
  const template = [
    'JAFFM Outpost · Catalog ' + publishedCatalog.sequence,
    listing ? listing.item.title + ' · ' + listing.number + ' (' + listing.item.id + ')' :
      'Page, project or collection and version',
    'Steps to reproduce',
    'What I expected',
    'What happened instead',
  ].join('\n\n');
  return `${heading(ctx, 'Report a problem', 'Write and review a draft here. Nothing is sent for you. Copy your draft before leaving this page.')}
    <div class="start-grid start-feedback">
      <section class="start-card start-card-body" aria-label="Report draft">
        <label class="field">Where did you run into trouble?
          <select id="start-topic" aria-controls="start-destination">
            ${topics.map(({ key, name }) => `<option value="${key}">${name}</option>`).join('')}
          </select>
        </label>
        <label class="field">Your draft
          <textarea id="start-draft" rows="11" autocomplete="off" spellcheck="false" aria-describedby="start-privacy">${esc(template)}</textarea>
        </label>
        <p class="start-action" id="start-privacy">Leave out passwords, keys, account names, private addresses, file paths and logs.</p>
        <div class="start-buttons">
          <button type="button" class="btn primary" id="start-copy">${icon('save')} Copy draft</button>
          <button type="button" class="btn soft" id="start-reset">Reset draft</button>
        </div>
        <p class="start-status" role="status"></p>
      </section>
      <aside class="start-side" aria-label="Where to send your report">
        <div class="start-card start-card-body" id="start-destination" aria-live="polite">
          ${destination(topics[0], icon)}
        </div>
        <div class="start-related">
          <h3>${icon('lock')} You decide what to share</h3>
          <p>This page keeps the draft in memory only. Opening a tracker in a new tab leaves your text here. Review it again before posting.</p>
        </div>
      </aside>
    </div>`;
}

export function renderStart(ctx) {
  const draw = ctx.route === 'start/operators' ? operators : ctx.route === 'start/report' ? report : players;
  return `<div class="outpost-start">${draw(ctx)}</div>`;
}

export function bindStart(ctx) {
  const area = ctx.root.querySelector('.outpost-start');
  const picker = area.querySelector('#start-choice');
  if (picker) {
    const options = choices(ctx.publishedCatalog, picker.value);
    picker.onchange = () => {
      const next = options.find(row => row.path === picker.value);
      if (!next) return;
      chosen.set(ctx, next.path);
      setViewQuery({item: next.path});
      area.querySelector('[data-start-missing]')?.remove();
      area.querySelector('[data-start-example]').innerHTML = starter(ctx, next);
      area.querySelector('[data-start-open]').innerHTML = openStep(ctx, next);
      area.querySelector('[data-start-status]').textContent =
        'Updated the download instructions and step 3 for ' + next.item.title + '.';
    };
  }

  const topic = area.querySelector('#start-topic');
  if (!topic) return;
  const draft = area.querySelector('#start-draft');
  const status = area.querySelector('.start-status');
  const copy = area.querySelector('#start-copy');
  topic.onchange = () => {
    const selected = topics.find(row => row.key === topic.value);
    if (selected) area.querySelector('#start-destination').innerHTML = destination(selected, ctx.icon);
  };
  draft.oninput = () => { status.textContent = ''; };
  copy.onclick = async () => {
    const text = draft.value;
    if (!text.trim()) {
      draft.focus();
      status.textContent = 'Write a few words about the problem before copying.';
      return;
    }
    if (copy.hasAttribute('aria-busy')) return;
    copy.setAttribute('aria-busy', 'true');
    status.textContent = '';
    try {
      await navigator.clipboard.writeText(text);
      if (draft.value === text) status.textContent = 'Draft copied. Nothing has been posted.';
    } catch {
      if (draft.value === text && draft.isConnected) {
        draft.focus();
        draft.select();
        status.textContent = 'Text selected. Use your device’s Copy command.';
      }
    } finally {
      copy.removeAttribute('aria-busy');
    }
  };
  area.querySelector('#start-reset').onclick = () => {
    if (draft.value !== draft.defaultValue && !window.confirm('Replace your edits with the original prompts?')) return;
    draft.value = draft.defaultValue;
    status.textContent = 'Draft reset.';
    draft.focus();
  };
}

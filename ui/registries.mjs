import { isStarter } from '../registry/listings.mjs';
import { reviewFile } from './share.mjs';
import { compareVersions } from '../model.mjs';
import { publisher, registryRoot, reviewedFile } from '../registry/live.mjs';

const number = new Intl.NumberFormat();
const releaseName = file => file.kind === 'project' ? 'v' + file.version : 'Revision ' + file.version;

function fileSource(release) {
  const listings = {};
  for (const [kind, group] of [['project','projects'],['collection','collections']]) {
    listings[kind] = new Map(release.catalog[group].map(item => {
      const current = kind === 'project'
        ? item.releases.reduce((best, entry) => compareVersions(best, entry.manifest.version) > 0
            ? best : entry.manifest.version, item.releases[0].manifest.version)
        : String(Math.max(...item.revisions.map(entry => entry.revision)));
      return [item.id, {item,current}];
    }));
  }
  return {
    id: 'swg-source', primary: true, name: 'SWG Source',
    files: release.index.files.map(record => {
      const {item, current} = listings[record.kind].get(record.id);
      return {
        ...record, record, title:item.title, by:item.by, description:item.description,
        current: current === record.version,
        example: isStarter(record),
        sourceURL:'https://github.com/'+record.repository+'/blob/'+record.revision+'/'+record.path
      };
    }).sort((a,b) => Number(a.example)-Number(b.example) || a.title.localeCompare(b.title) ||
      (a.kind === b.kind ? (a.kind==='project' ? compareVersions(b.version,a.version) : Number(b.version)-Number(a.version)) : a.kind.localeCompare(b.kind)))
  };
}

export function saveReviewed(record, bytes) {
  const name = [record.id, record.version].join('-') + '.' + record.kind + '.json';
  const a = document.createElement('a');
  a.download = name;
  a.href = URL.createObjectURL(new Blob([bytes], {type:'application/json'}));
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  return name;
}

export function registryStatus({ registry, esc }) {
  const { checkedAt, source, checking, warning, release } = registry;
  const date = new Date(release.catalog.publishedAt);
  const status = checking ? 'Checking for updates…' : source === 'live' && checkedAt
    ? 'Verified with GitHub at ' + new Date(checkedAt).toLocaleTimeString()
    : source === 'stored' ? 'Previously verified in this browser' : 'Included with this site';
  return `<div class="registry-state wrap" ${source === 'live' && !warning ? 'data-live' : ''}>
    <span>Catalog ${release.catalog.sequence} · Published ${esc(date.toLocaleDateString(undefined, { dateStyle:'medium' }))}</span>
    <span class="reg-health">${esc(status)}</span>
    ${warning ? `<p class="callout attn full">${esc(warning)}</p>` : ''}
  </div>`;
}

export function renderRegistries(ctx) {
  const {publishedCatalog: catalog, registry, esc, icon} = ctx;
  const row = fileSource(registry.release);
  return `<div class="registry-page wrap">
    <header class="lead">
      <span class="eyebrow">${icon('globe')} SWG Source</span>
      <div class="pair full"><h1>Mod registry</h1>
        <button type="button" data-update-check class="btn" ${registry.canRefresh ? '' : 'disabled'}>
          ${icon('refresh')} Check for updates
        </button>
      </div>
      <div role="status" data-release-status>${registryStatus(ctx)}</div>
    </header>
    <div class="reg-actions">
      <a href="#start">${icon('monitor')} <span><strong>Play with mods</strong><small>Use your own Web Client</small></span>${icon('next')}</a>
      <a href="#submit">${icon('git')} <span><strong>Submit a project</strong><small>Prepare a release for review</small></span>${icon('next')}</a>
      <a href="#start/operators">${icon('layers')} <span><strong>Run a galaxy</strong><small>Plan client and server files</small></span>${icon('next')}</a>
    </div>
    <section class="box registry-source" data-registry="swg-source">
      <h2>Projects and collections</h2>
      <p>Review a file in this browser or download the original JSON. Outpost checks the file against the signed record and its release history before opening it. A verified file can still require special setup.</p>
      ${row.files.length ? files(ctx, row) : '<p>No files have been published yet.</p>'}
    </section>
    ${catalog.features.length ? `<section class="box reg-galaxies">
      <h2>Galaxy projects</h2><p>These projects require support from a server operator. Check the matching client files before playing.</p>
      ${catalog.features.map(item => `<a class="reg-feature" href="#feature/${esc(item.id)}">
        ${icon(item.delivery ? 'ship' : 'globe')} <strong>${esc(item.title)}</strong> <span>${esc(item.by)} · ${item.delivery ? 'Player files' : 'Source only'}</span> ${icon('next')}</a>`).join('')}
    </section>` : ''}
    <details class="registry-technical">
      <summary>Publisher and signature details</summary>
      <p>The Web Client and Outpost check the same SWG Source public key. Opening a project here does not change the files or profiles on your computer.</p>
      <dl class="registry-identity">
        <div><dt>Key fingerprint · SHA-256</dt><dd><code>${publisher}</code></dd></div>
        <div><dt>Catalog digest · SHA-256</dt><dd><code>${esc(registry.release.index.catalogSha256)}</code></dd></div>
      </dl>
      <div class="row">
        <a class="lnk" href="${registryRoot}registry.json">Connection file</a>
        <a class="lnk" href="${registryRoot}v1/catalog.json">Signed catalog</a>
        <a class="lnk" href="${registryRoot}v1/files.json">Signed file index</a>
        <a class="lnk" href="https://github.com/SWG-Source/mods/tree/outpost-registry">Registry on GitHub</a>
      </div>
      <p class="small">Source links show the publisher’s current files. The digests above describe the release open in this tab.</p>
    </details>
    <p class="small">Looking for the older uploads? <a href="archive/index.html">Browse the separate community archive</a>.</p>
  </div>`;
}

export function bindRegistryCheck(ctx) {
  const btn = ctx.root.querySelector('[data-update-check]');
  if (!btn) return;
  btn.disabled = ctx.registry.checking || !ctx.registry.canRefresh;
  btn.onclick = () => ctx.checkRegistry(true);
}

function fileRow(ctx, row, file, index) {
  const { esc, icon } = ctx;
  const format = file.kind === 'project' ? 'Project' : 'Collection';
  const version = esc(releaseName(file));
  const title = esc(file.title);
  const source = `<a href="${esc(file.sourceURL)}" target="_blank" rel="noopener noreferrer">
    ${icon('git')} ${esc(file.repository)} ${icon('arrow')}</a>`;
  // A matching ID in another registry says nothing about a local listing.
  const deferred = row.primary && ctx.state.deferred?.find(item => item.kind === file.kind && item.id === file.id);
  const name = row.primary && !deferred ? `<a href="#${esc(file.kind)}/${esc(file.id)}/${esc(file.version)}">${title}</a>` : title;
  return `<article class="registry-file" data-file-index="${index}">
    <div class="column">
      <h3>${name} <span class="small">${version}</span></h3>
      ${deferred ? `<p class="warm">${esc(deferred.reason)} <a href="#library/imports">Review local imports</a></p>` : ''}
      <div class="small">${file.example ? 'Starter example · ' : ''}${format} · By ${esc(file.by)} · ${number.format(file.bytes)} bytes</div>
      <details>
        <summary>Source and checksum</summary>
        ${file.description ? `<p>${esc(file.description)}</p>` : ''}
        ${source}
        <dl class="registry-identity">
          <div><dt>File</dt><dd><code>${esc(file.path)}</code></dd></div>
          <div><dt>Commit</dt><dd><code>${esc(file.revision)}</code></dd></div>
          <div><dt>SHA-256</dt><dd><code>${esc(file.sha256)}</code></dd></div>
        </dl>
      </details>
    </div>
    <div class="actions">
      <button type="button" class="smallbtn" data-registry-review
        aria-label="Review · ${title} · ${version}">Review</button>
      <button type="button" class="smallbtn soft" data-registry-download
        aria-label="Download JSON · ${title} · ${version}">${icon('download')} Download JSON</button>
    </div>
    <div class="registry-result" role="status" data-file-result></div>
  </article>`;
}

const pageSize = 20;
function matchingFiles(row, query) {
  const current = [], previous = [];
  row.files.forEach((file, index) => {
    if (!query || [file.id, file.title, file.by, file.repository, file.version].join(' ').toLowerCase().includes(query))
      (file.current ? current : previous).push(index);
  });
  return { current, previous };
}

function batch(ctx, row, results, offset, group) {
  const end = offset + pageSize;
  const more = results.length - end;
  return results.slice(offset, end).map(index => fileRow(ctx, row, row.files[index], index)).join('') +
    (more > 0 ? `<button type="button" class="smallbtn soft" data-more-files="${group}" data-offset="${end}">
      Show more · ${number.format(more)} left</button>` : '');
}

function fileResults(ctx, row, { current, previous }) {
  if (!current.length && !previous.length) return '<p role="status">No files match.</p>';
  return batch(ctx, row, current, 0, 'current') +
    (previous.length ? `<details class="registry-history"><summary>Earlier releases · ${number.format(previous.length)}</summary>
      <div data-history></div></details>` : '');
}

function files(ctx, row) {
  if (!row.files.length) return '';
  const matches = matchingFiles(row, '');
  return `<div class="registry-files full">
    <div class="pair">
      <h3>Reviewed files <span class="small" data-file-total>· ${number.format(matches.current.length)}</span></h3>
      ${row.files.length > 4 ? `<label class="field"><input type="search" data-file-filter
        aria-label="Find files from ${ctx.esc(row.name)}" placeholder="Find a file"></label>` : ''}
    </div>
    <div data-file-results>${fileResults(ctx, row, matches)}</div>
  </div>`;
}

export function bindRegistries(ctx) {
  const page = ctx.root.querySelector('.registry-page');
  const release = ctx.registry.release;
  const row = fileSource(release);
  const controller = new AbortController();
  const {signal} = controller;
  bindRegistryCheck(ctx);
  for (const section of page.querySelectorAll('[data-registry]')) {
    const filter = section.querySelector('[data-file-filter]');
    const results = section.querySelector('[data-file-results]');
    let matches = matchingFiles(row, '');
    function historyRows(expand) {
      const history = results?.querySelector('.registry-history');
      if (!history) return;
      history.ontoggle = () => {
        const target = history.querySelector('[data-history]');
        if (history.open && !target.childElementCount)
          target.innerHTML = batch(ctx, row, matches.previous, 0, 'previous');
      };
      if (expand) history.open = true;
    }
    historyRows(false);
    if (filter) filter.oninput = () => {
      const query = filter.value.trim().toLowerCase();
      matches = matchingFiles(row, query);
      section.querySelector('[data-file-total]').textContent = '· ' + number.format(matches.current.length);
      results.innerHTML = fileResults(ctx, row, matches);
      historyRows(!!query);
    };
    section.onclick = async event => {
      const button = event.target.closest('button');
      if (!button || button.disabled) return;
      if (button.dataset.moreFiles) {
        const group = button.dataset.moreFiles;
        button.insertAdjacentHTML('afterend', batch(ctx, row, matches[group], Number(button.dataset.offset), group));
        const next = button.nextElementSibling;
        button.remove();
        next?.querySelector('a, summary, button')?.focus();
        return;
      }
      const review = button.hasAttribute('data-registry-review');
      if (!review && !button.hasAttribute('data-registry-download')) return;
      const node = button.closest('[data-file-index]');
      const file = row.files[node.dataset.fileIndex];
      const status = node.querySelector('[data-file-result]');
      const controls = node.querySelectorAll('button');
      controls.forEach(control => { control.disabled = true; });
      status.textContent = 'Checking the source file…';
      status.classList.remove('warn');
      try {
        const bytes = await reviewedFile(release, file.record, signal);
        if (!node.isConnected || signal.aborted) return;
        if (review) return reviewFile(ctx, bytes);
        const filename = saveReviewed(file.record, bytes);
        status.textContent = 'File verified. Sent ' + filename + ' to your browser.';
      } catch (error) {
        if (signal.aborted) return;
        status.classList.add('warn');
        status.textContent = error.name==='TimeoutError' ? 'GitHub timed out. Please try again.' :
          error instanceof TypeError ? 'Could not reach the file on GitHub. Check your connection and retry.' :
          error.message;
      } finally {
        controls.forEach(control => { control.disabled = false; });
      }
    };
  }
  return () => controller.abort();
}

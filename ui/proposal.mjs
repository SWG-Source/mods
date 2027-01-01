import { checkProposal } from './proposal-source.mjs';

const registry = 'https://github.com/SWG-Source/mods';
const guide = registry + '/blob/outpost-registry/docs/Submissions.md';
const folder = registry + '/tree/outpost-registry/submissions';
const external = 'target="_blank" rel="noopener noreferrer"';
const sourceLink = row => 'https://github.com/' + row.repository + '/blob/' + row.revision + '/' + row.path;
const filename = row => [row.kind, row.id, row.version].join('-') + '.json';
const releaseName = row => row.kind === 'project' ? 'v' + row.version : 'Revision ' + row.version;

export function renderProposal(ctx) {
  const { icon } = ctx;
  return `<nav class="crumb" aria-label="Breadcrumb"><a href="#tools">Creator tools</a>${icon('next')}<strong>Submit</strong></nav>
    <section class="proposal" data-proposal>
      <header class="lead">
        <h1>Submit a mod or collection</h1>
        <p>Check an export before you publish it. Once it’s on GitHub, create a proposal for the catalog.</p>
      </header>
      <div class="proposal-layout">
        <div class="proposal-work">
          <form class="proposal-form" autocomplete="off">
            <div class="proposal-heading">
              <h2>Find your export</h2>
              <a class="lnk" href="#tools">Creator tools ${icon('arrow')}</a>
            </div>
            <div class="proposal-source" role="group" aria-label="Choose how to find your file">
              <button type="button" data-mode="url" aria-pressed="true" aria-controls="proposal-link">GitHub link</button>
              <button type="button" data-mode="fields" aria-pressed="false" aria-controls="proposal-fields">Repository</button>
              <button type="button" data-mode="local" aria-pressed="false" aria-controls="proposal-local">Local file</button>
            </div>
            <fieldset id="proposal-link" class="proposal-inputs">
              <legend class="proposal-sr">Find by file link</legend>
              <label class="field" for="proposal-url">Public GitHub file URL
                <input type="url" id="proposal-url" name="fileLink" required maxlength="1024" inputmode="url"
                  spellcheck="false" autocapitalize="none" aria-describedby="proposal-url-tip">
              </label>
              <small id="proposal-url-tip">Open your <code>.json</code> file on GitHub and paste the address here. A raw file link works too.</small>
            </fieldset>
            <fieldset id="proposal-fields" class="proposal-inputs" disabled hidden>
              <legend class="proposal-sr">Find by repository and path</legend>
              <label class="field">Repository
                <input type="text" name="repository" required maxlength="160" spellcheck="false" autocapitalize="none"
                  aria-describedby="proposal-repository-tip">
              </label>
              <small id="proposal-repository-tip">Use <code>owner/repository</code> or its public GitHub URL.</small>
              <label class="field">File path
                <input type="text" name="path" required maxlength="240" spellcheck="false" autocapitalize="none"
                  aria-describedby="proposal-path-tip">
              </label>
              <small id="proposal-path-tip">Start at the repository root. Include the filename and <code>.json</code> extension.</small>
              <div class="proposal-ref">
                <label class="field">Revision type
                  <select name="refType">
                    <option value="branch">Branch or commit</option>
                    <option value="tag">Tag</option>
                  </select>
                </label>
                <label class="field"><span data-ref-label>Branch or commit</span>
                  <input type="text" name="revision" maxlength="240" spellcheck="false" autocapitalize="none"
                    aria-describedby="proposal-ref-tip">
                </label>
              </div>
              <small id="proposal-ref-tip">Leave blank for the default branch, or enter a full branch name or 40-character commit ID.</small>
            </fieldset>
            <fieldset id="proposal-local" class="proposal-inputs" disabled hidden>
              <legend class="proposal-sr">Check a local export</legend>
              <label class="field">Project or collection export
                <input type="file" name="exportFile" required accept=".json,application/json" aria-describedby="proposal-local-tip">
              </label>
              <small id="proposal-local-tip">Select one JSON file up to 2 MiB. The file and its name stay in this browser. A GitHub link is required to create a proposal.</small>
            </fieldset>
            <div class="proposal-actions">
              <button type="submit" class="btn primary" data-check>${icon('search')} Check file</button>
              <button type="button" class="btn soft" data-cancel hidden>Cancel</button>
              <small data-private>Read-only. No sign-in or upload.</small>
            </div>
            <p class="proposal-progress" role="status" aria-live="polite" aria-atomic="true"></p>
          </form>
          <div class="proposal-result" data-result tabindex="-1"></div>
        </div>
        <aside class="proposal-help" aria-labelledby="proposal-help-heading">
          <h2 id="proposal-help-heading">How to get listed</h2>
          <ol>
            <li><strong>Prepare the full export</strong>
              <p>Check the file privately first. Include the release history, credits and sharing terms. When you have permission, commit it to a public repository you control.</p></li>
            <li><strong>Review the proposal</strong>
              <p>Paste the GitHub link and check the exact release, terms and commit. Your mod stays in your repository.</p></li>
            <li><strong>Open a pull request</strong>
              <p>Add the downloaded JSON to <a href="${folder}" ${external}>submissions/</a> on the <code>outpost-registry</code> branch of <strong>SWG-Source/mods</strong>. Maintainers review each addition. See the <a href="${guide}" ${external}>registry instructions</a>.</p></li>
          </ol>
          <p class="proposal-other"><a class="lnk" href="${registry}/pulls?q=is%3Apr+is%3Aopen+base%3Aoutpost-registry" ${external}>Check open submissions ${icon('arrow')}</a> before starting another request for the same release.</p>
          <p class="proposal-other">Have a ZIP, TRE or server project? <a class="lnk" href="#import">Check the repository</a> and read the <a class="lnk" href="#guides/Galaxy-files">galaxy file guide</a>.</p>
          <a class="proposal-guide" href="#guides/Submitting">${icon('book')} Step-by-step creator guide ${icon('arrow')}</a>
        </aside>
      </div>
    </section>`;
}

function dependencies(ctx, result) {
  const { row, selected, choices } = result;
  const pins = row.kind === 'collection'
    ? [...selected.required.map(item => [item, 'Required']),
      ...selected.optional.map(item => [item, choices.includes(item.project) ? 'Optional · selected' : 'Optional'])]
    : Object.entries(selected.manifest.requires).map(([project, version]) => [{ project, version }, 'Required']);
  if (!pins.length) return '';
  const projects = new Map(ctx.publishedCatalog.projects.map(project => [project.id, project]));
  return `<details class="proposal-details">
    <summary>Included releases and terms (${pins.length})</summary>
    <ul class="proposal-pins">${pins.map(([pin, role]) => {
      const project = projects.get(pin.project);
      return `<li>
        <small>${role}</small>
        <a href="#project/${ctx.esc(pin.project)}/${ctx.esc(pin.version)}">${ctx.esc(project.title)} v${ctx.esc(pin.version)}</a>
        <span>By ${ctx.esc(project.by)}</span><p>${ctx.esc(project.license)}</p>
      </li>`;
    }).join('')}</ul>
  </details>`;
}

function markedPrivate({ row, item }) {
  return row.kind === 'project' &&
    /^(?:private use only|private draft|no redistribution|do not redistribute)(?:\b|$)/i.test(item.license.trim());
}

// The public record has no operator data. All editorial decisions and the
// wording on ownership and game results are left to the person submitting it.
function pullRequestDraft({ row, identity }) {
  return [
    'Request review of `' + row.id + '` · ' + releaseName(row),
    '',
    'Source export at the reviewed commit',
    sourceLink(row),
    '',
    'GitHub owner `' + identity.owner + '` (ID ' + identity.ownerId + ')',
    'Repository ID `' + identity.repositoryId + '`',
    'SHA-256 `' + row.sha256 + '`',
    '',
    '- My connection to the creator and repository',
    '- Permission to share and link to the terms',
    '- What changed, including dependencies and optional choices',
    '- Client version and any required galaxy changes',
    '- In-game results or what still needs to be checked'
  ].join('\n');
}

function feedback(ctx, result) {
  const { row, identity, item, selected, comparison, latest, approved, changedPins } = result;
  const { esc, icon } = ctx;
  const published = comparison === 'published';
  const exact = published && row.sha256 === approved.sha256 && row.bytes === approved.bytes;
  const original = identity && exact && row.repository === approved.repository && row.revision === approved.revision && row.path === approved.path;
  const headline = {
    published: 'Already published', bundle: 'Add a reviewed download',
    new: 'Ready for review', update: 'New release ready for review'
  }[comparison];
  let summary;
  if (published) {
    summary = original ? 'This exact GitHub file and commit match the signed catalog. No new proposal is needed.'
      : exact ? 'This file matches an approved download byte for byte. No new proposal is needed.'
      : 'This release is already listed. The files differ, which can happen with formatting or optional choices. Only changes to the release itself need a newer version.';
  } else if (comparison === 'bundle') {
    summary = 'The release matches the catalog and has no reviewed file yet. This proposal adds a download to the existing listing.';
  } else if (comparison === 'update') {
    summary = 'The published history through ' + latest + ' matches. This proposal adds one newer release.';
  } else {
    summary = 'The export and its references passed the catalog checks. Confirm the source, creator credit and terms before submitting.';
  }
  const route = '#' + row.kind + '/' + row.id + '/' + row.version;
  const documentLink = identity && sourceLink(row);
  if (!identity && !published) {
    summary = 'The release and its dependencies match the catalog rules. Commit this export to your public repository and check its GitHub link to make a proposal.';
  }
  const restricted = !published && markedPrivate(result);
  if (restricted) summary = 'The export passed the file checks. Its terms say it is private. Keep it private unless the creator grants permission to share it. If you own it, update the terms in the editor and export again.';
  const name = filename(row);
  return `<article class="proposal-report" aria-labelledby="proposal-title">
    <div class="proposal-verdict ${restricted || published && !exact ? 'is-different' : ''}">
      ${icon(restricted || published && !exact ? 'warn' : 'check')}
      <div><h3>${restricted ? 'Private export' : !identity && !published ? 'Export checked' : esc(headline)}</h3><p>${esc(summary)}</p></div>
    </div>
    <header class="proposal-identity">
      <img src="${esc(ctx.art(item.art))}" alt="" width="86" height="86">
      <div>
        <span class="eyebrow">${row.kind === 'project' ? 'Mod' : 'Collection'} · ${esc(releaseName(row))}</span>
        <h2 id="proposal-title">${esc(item.title)}</h2>
        <p>By <strong>${esc(item.by)}</strong></p>
      </div>
    </header>
    <dl class="proposal-meta">
      <dt>Source</dt>
      <dd>${identity ? `<a href="${esc(documentLink)}" ${external}>${esc(row.repository)}/${esc(row.path)}</a>
        <small>Commit <code>${row.revision.slice(0, 12)}</code>${identity.type === 'commit' ? '' : ` · ${identity.type} ${esc(identity.name)}`}</small>` : 'Local export · kept in this tab'}</dd>
      <dt>Release notes</dt><dd>${esc(selected.notes)}</dd>
      <dt>Sharing terms</dt><dd>${row.kind === 'project' ? esc(item.license) : 'Each included project keeps its own license. State how others may share your collection in the pull request.'}</dd>
      ${item.source ? `<dt>Creator’s link</dt><dd>${esc(item.source)}</dd>` : ''}
    </dl>
    ${identity?.archived ? '<p class="proposal-note">This repository is archived. Confirm that its published file will stay available.</p>' : ''}
    ${changedPins ? '<p class="proposal-note">The required or optional releases changed. Explain the changes and compatibility in your pull request.</p>' : ''}
    ${dependencies(ctx, result)}
    <details class="proposal-details">
      <summary>File verification</summary>
      <dl class="proposal-meta">
        <dt>Catalog</dt><dd>Sequence ${esc(ctx.publishedCatalog.sequence)}</dd>
        ${identity ? `<dt>Repository</dt><dd>${esc(row.repository)} · ID ${identity.repositoryId}</dd>
        <dt>Owner</dt><dd>${esc(identity.owner)} · ID ${identity.ownerId}</dd>
        <dt>Commit</dt><dd><code>${row.revision}</code></dd>` : ''}
        <dt>File size</dt><dd>${row.bytes.toLocaleString()} bytes</dd>
        <dt>SHA-256</dt><dd><code>${row.sha256}</code></dd>
        ${published ? `<dt>Reviewed file</dt><dd><a href="${esc(sourceLink(approved))}" ${external}>${esc(approved.repository)}/${esc(approved.path)}</a>
          <small>SHA-256 <code>${esc(approved.sha256)}</code></small></dd>` : ''}
      </dl>
      <p>These checks cover the export and its dependencies. Maintainers still review ownership, sharing terms and in-game behavior.</p>
    </details>
    ${published ? `<div class="proposal-actions">
      <a class="btn primary" href="${esc(route)}">View listing ${icon('arrow')}</a>
      <a class="btn" href="${esc(sourceLink(approved))}" ${external}>Reviewed file ${icon('git')}</a>
    </div>` : restricted ? `<div class="proposal-actions">
      <a class="btn" href="#tools">Back to creator tools ${icon('arrow')}</a>
    </div>` : !identity ? `<div class="proposal-actions">
      <button type="button" class="btn primary" data-next-link>Check a GitHub link ${icon('arrow')}</button>
    </div>` : `<details class="proposal-details">
      <summary>Preview proposal JSON</summary><pre>${esc(JSON.stringify(row, null, 2))}</pre>
    </details>
    <section class="proposal-next" aria-labelledby="proposal-next-title">
      <h3 id="proposal-next-title">Request a catalog review</h3>
      <p>Add just this file to your fork of <strong>SWG-Source/mods</strong>.</p>
      <code>submissions/${esc(name)}</code>
      <div class="proposal-actions">
        <button class="btn primary" type="button" data-download>${icon('download')} Download proposal</button>
        <a class="btn soft" href="${folder}" ${external}>Open submissions ${icon('arrow')}</a>
      </div>
      <p>Open a pull request against <code>outpost-registry</code>. Explain who owns the source, link the sharing terms and list any client or galaxy requirements.</p>
      <details class="proposal-details">
        <summary>Draft a pull request description</summary>
        <p>Fill in the last five lines before posting on GitHub. Keep account details, private logs and keys out of public comments.</p>
        <label class="field">Description<textarea rows="11" spellcheck="false" data-description>${esc(pullRequestDraft(result))}</textarea></label>
        <button type="button" class="btn soft" data-copy-description>Copy description</button>
      </details>
      <p class="proposal-download-status" role="status"></p>
    </section>`}
  </article>`;
}

export function bindProposal(ctx) {
  const page = ctx.root.querySelector('[data-proposal]');
  const form = page.querySelector('form');
  const fields = form.elements;
  const submit = form.querySelector('[data-check]');
  const cancel = form.querySelector('[data-cancel]');
  const privateNote = form.querySelector('[data-private]');
  const status = form.querySelector('.proposal-progress');
  const result = page.querySelector('[data-result]');
  const events = new AbortController();
  const listen = (target, event, handler) => target.addEventListener(event, handler, { signal: events.signal });
  let current, download, usingLast = false;

  function busy(pending) {
    form.setAttribute('aria-busy', String(pending));
    submit.disabled = pending;
    cancel.hidden = !pending;
    privateNote.hidden = pending;
  }

  function clear() {
    current?.abort();
    current = download = null;
    usingLast = false;
    status.textContent = '';
    result.replaceChildren();
    busy(false);
  }

  function mode(selected) {
    clear();
    for (const button of form.querySelectorAll('[data-mode]')) {
      const active = selected === button.dataset.mode;
      button.setAttribute('aria-pressed', String(active));
      const group = form.querySelector('#' + button.getAttribute('aria-controls'));
      group.hidden = group.disabled = !active;
    }
    privateNote.textContent = selected === 'local' ? 'Your file stays in this tab.' : 'Read-only. No sign-in or upload.';
    form.querySelector('fieldset:not([disabled]) input').focus();
  }

  function show(html) {
    result.innerHTML = html;
    result.focus({ preventScroll: true });
    result.scrollIntoView({ block: 'nearest' });
  }

  function showError(error) {
    const link = error.listing ? `<a href="#${ctx.esc(error.listing)}">View published listing ${ctx.icon('arrow')}</a>` : '';
    show(`<div class="proposal-verdict is-error" role="alert">${ctx.icon('warn')}
      <div><h3>Check the export</h3><p>${ctx.esc(error.message)}</p>${link}</div></div>`);
  }

  listen(document.querySelector('#last-export button'), 'click', () => {
    if (usingLast) clear();
  });
  listen(form, 'input', clear);
  listen(form, 'change', event => {
    if (event.target !== fields.refType) return;
    clear();
    const tag = fields.refType.value === 'tag';
    fields.revision.required = tag;
    form.querySelector('[data-ref-label]').textContent = tag ? 'Tag name' : 'Branch or commit';
    form.querySelector('#proposal-ref-tip').textContent = tag
      ? 'Use the full Git tag, including any prefix.'
      : 'Leave blank for the default branch, or enter a full branch name or 40-character commit ID.';
  });
  for (const button of form.querySelectorAll('[data-mode]')) {
    listen(button, 'click', () => mode(button.dataset.mode));
  }
  listen(cancel, 'click', () => {
    clear();
    status.textContent = 'Check cancelled.';
    submit.focus();
  });
  listen(form, 'submit', event => {
    event.preventDefault();
    let input;
    if (!fields.exportFile.closest('fieldset').disabled) input = { file: fields.exportFile.files[0] };
    else if (!fields.fileLink.closest('fieldset').disabled) input = { url: fields.fileLink.value.trim() };
    else input = {
      repository: fields.repository.value.trim(), path: fields.path.value.trim(),
      ref: fields.revision.value.trim(), tag: fields.refType.value === 'tag'
    };
    void runCheck(input);
  });

  async function runCheck(input) {
    clear();
    usingLast = !!input.file && input.file === ctx.authorExport;
    const controller = current = new AbortController();
    const catalog = ctx.publishedCatalog;
    const files = ctx.publishedFiles;
    busy(true);
    try {
      const checked = await checkProposal(input, catalog, files, controller.signal, message => {
        if (!controller.signal.aborted) status.textContent = message;
      });
      if (controller.signal.aborted) return;
      if (ctx.hasPendingRelease() || catalog !== ctx.publishedCatalog || files !== ctx.publishedFiles)
        throw new Error('A new catalog is available. Open the new catalog, then check your file again.');
      const report = feedback(ctx, checked);
      if (checked.identity && !checked.approved && !markedPrivate(checked)) download = { catalog, files, row: checked.row };
      if (checked.approved) status.textContent = 'Already published.';
      else if (markedPrivate(checked)) status.textContent = 'Private export. Review sharing terms.';
      else status.textContent = checked.identity
        ? 'File checked. Your proposal is ready to review.' : 'Local check complete. Nothing was uploaded.';
      show(report);
    } catch (error) {
      if (!controller.signal.aborted) {
        download = null;
        status.textContent = '';
        showError(error);
      }
    } finally {
      if (current === controller) {
        current = null;
        busy(false);
      }
    }
  }

  if (new URLSearchParams(location.hash.split('?')[1]).get('last') === '1') {
    // Consume the request so Back or a copied URL cannot select a different export.
    history.replaceState(history.state, '', '#submit');
    mode('local');
    if (ctx.authorExport) void runCheck({ file: ctx.authorExport });
    else status.textContent = 'Choose your exported JSON. Files are kept only in the tab that created them.';
  }

  listen(result, 'click', async event => {
    if (event.target.closest('[data-next-link]')) return mode('url');
    const copy = event.target.closest('[data-copy-description]');
    if ((!copy && !event.target.closest('[data-download]')) || !download) return;
    if (ctx.hasPendingRelease() || download.catalog !== ctx.publishedCatalog || download.files !== ctx.publishedFiles) {
      clear();
      showError(new Error('The catalog changed. Check your file again before downloading.'));
      return;
    }
    const note = result.querySelector('.proposal-download-status');
    if (copy) {
      const draft = result.querySelector('[data-description]');
      try {
        await navigator.clipboard.writeText(draft.value);
        note.textContent = 'Description copied. Nothing was posted.';
      } catch {
        draft.focus();
        draft.select();
        note.textContent = 'Text selected. Use your device’s Copy command.';
      }
      return;
    }
    try {
      ctx.save(filename(download.row), download.row);
      note.textContent = 'Download requested. Check your downloads for ' + filename(download.row) + '. Nothing has been submitted.';
    } catch {
      note.textContent = 'Download unavailable. Copy the proposal JSON above and save it with the displayed filename.';
    }
  });
  return () => { current?.abort(); events.abort(); };
}

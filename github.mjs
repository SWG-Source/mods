/**
 * JAFFM Outpost public GitHub intake. Only repository coordinates and refs go to
 * the API. Never fetch an archive, an attachment or a commit diff.
 */
const sha = /^[0-9a-f]{40}$/
const isSha = value => typeof value === 'string' && sha.test(value)

function validRef(value) {
  if (typeof value !== 'string' || !value || new TextEncoder().encode(value).length > 512) return false
  for (const char of value) {
    const code = char.codePointAt(0)
    if (code <= 32 || code === 127 || '~^:?*[\\'.includes(char)) return false
  }
  return !value.includes('..') && !value.includes('@{') && !value.endsWith('.') &&
    value.split('/').every(part => part && !part.startsWith('.') && !part.endsWith('.lock'))
}

function decodeRef(path) {
  let value
  try { value = decodeURIComponent(path) }
  catch { throw Error('Copy the full tag or branch link. Its URL encoding is incomplete.') }
  if (!validRef(value)) throw Error('Check the tag or branch name. Copy the full link from GitHub.')
  return value
}

function sourceLinks(input) {
  const text = String(input)
  if (text.length > 32768) throw Error('Paste a shorter post or just the GitHub link.')
  const s = text.replace(/\\([:/#*])/g, '$1')
  const candidates = s.matchAll(/(?:^|[\s(<[*])https:\/\/github\.com\/([a-z0-9][a-z0-9-]{0,38})\/([a-z0-9_.-]{1,100})(?=[\s)*>\]?#/]|$)/gi)
  const unique = new Set(), pins = new Set(), prefixes = new Set(), tags = new Set(), refs = new Set()
  for (const match of candidates) {
    const [, owner, raw] = match
    const name = raw.replace(/\.+$/, '').replace(/\.git$/i, '')
    if (!/^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(name)) throw Error('Check the public GitHub repository name.')
    unique.add(owner.toLowerCase() + '/' + name.toLowerCase())
    const suffix = s.slice(match.index + match[0].length)
    const path = (suffix.match(/^\/[^\s)*>\]?#]*/)?.[0] || '').replace(/\.+$/, '').replace(/\/$/, '')
    if (!path) continue
    const tag = path.match(/^\/(?:releases\/tag|tree\/refs\/tags)\/(.+)$/)
    if (tag) {
      tags.add(decodeRef(tag[1]))
      continue
    }
    const source = path.match(/^\/(commit|tree|blob)\/([^/]+)(\/.*)?$/)
    if (!source || (source[1] === 'commit' && source[3]))
      throw Error('Use a repository root, a specific release under /releases/tag/ or a full commit link.')
    const ref = decodeRef(source[2])
    if (isSha(ref.toLowerCase())) pins.add(ref.toLowerCase())
    else if (/^[a-f0-9]{7,39}$/i.test(ref)) prefixes.add(ref.toLowerCase())
    else if (source[1] === 'tree' && !source[3]) refs.add(ref)
    else throw Error('This link does not identify an exact revision. Paste a release link or copy a full commit permalink.')
  }
  if (unique.size !== 1) throw Error(unique.size ? 'Paste just one GitHub repository link.' : 'Use the public GitHub project link or paste a post containing one.')
  if (tags.size + refs.size > 1) throw Error('Choose just one tag or branch link to check.')
  return { repository: [...unique][0], pins, prefixes, tag: [...tags][0], ref: [...refs][0] }
}

export function repositoryFromText(input) {
  return sourceLinks(input).repository
}

export function reviewTarget(input, revision = '') {
  const { repository, pins, prefixes, tag, ref } = sourceLinks(input)
  const supplied = revision.trim().toLowerCase()
  if (supplied && !isSha(supplied)) throw Error('Enter a full 40-character commit SHA.')
  if (supplied && pins.size && !pins.has(supplied)) throw Error('The SHA differs from the link. Correct the SHA or paste the repository root to check a different revision.')
  if (!supplied && pins.size > 1) throw Error('This post contains multiple revisions. Enter the full SHA of the one you want to check.')
  const selected = supplied || [...pins][0] || ''
  if (!selected && prefixes.size) throw Error('This link has an incomplete commit ID. Enter its full SHA to continue.')
  if ([...prefixes].some(prefix => !selected.startsWith(prefix))) throw Error('The full SHA must start with the short ID in the link.')
  return { repository, revision: selected, tag, ref }
}

export function savedReference(data) {
  const names = (rows, limit) => Array.isArray(rows) && rows.length <= limit && rows.every(s => typeof s === 'string')
  const counts = (rows, total, truncated) => total === undefined && truncated === undefined ||
    Number.isSafeInteger(total) && total >= rows.length && truncated === (total > rows.length)
  const valid = data?.format === 'outpost-github-intake/1' && data.installable === false &&
    typeof data.repository === 'string' && /^[A-Za-z0-9-]+\/[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(data.repository) &&
    data.url === 'https://github.com/' + data.repository && typeof data.revision === 'string' &&
    isSha(data.revision) && (data.tree === undefined || isSha(data.tree)) && typeof data.observedAt === 'string' && Number.isFinite(Date.parse(data.observedAt)) &&
    names(data.files, 200) && counts(data.files, data.fileCount, data.filesTruncated) && names(data.signals, 32) &&
    Array.isArray(data.releaseSample) && data.releaseSample.length <= 8 &&
    (data.sourceBranch === undefined || validRef(data.sourceBranch)) &&
    (data.sourceTag === undefined || (validRef(data.sourceTag) && data.sourceBranch === undefined &&
      data.releaseSample.length <= 1 && data.releaseSample.every(row => row?.tag === data.sourceTag))) &&
    data.releaseSample.every(release =>
      typeof release?.tag === 'string' && Array.isArray(release.assets) && release.assets.length <= 50 &&
      counts(release.assets, release.assetCount, release.assetsTruncated) &&
      release.assets.every(asset => typeof asset?.name === 'string' && Number.isSafeInteger(asset.bytes) && asset.bytes >= 0))
  if (!valid) throw Error('Choose a JSON reference exported by Check a repository.')
  return data
}

async function metadata(url, signal, optional = false) {
  const timeout = AbortSignal.timeout(20000)
  const result = await fetch(url, {
    headers: { Accept: 'application/vnd.github+json' }, redirect: 'error', credentials: 'omit',
    referrerPolicy: 'no-referrer', cache: 'no-store',
    signal: signal && AbortSignal.any ? AbortSignal.any([signal, timeout]) : timeout
  })
  if (optional && result.status === 404) return null
  if (!result.ok) {
    if (result.status === 403 || result.status === 429) throw Error('GitHub access is limited. Retry later or open a saved reference.')
    if (result.status === 404) throw Error('GitHub could not find this public project or revision. Check the repository and commit.')
    throw Error('GitHub returned HTTP ' + result.status + '.')
  }
  const cap = 3000000
  if (Number(result.headers.get('content-length') || 0) > cap) throw Error('Metadata exceeds the review limit.')
  const reader = result.body.getReader(), decoder = new TextDecoder()
  let size = 0, value = ''
  for (;;) {
    const chunk = await reader.read()
    if (chunk.done) break
    size += chunk.value.byteLength
    if (size > cap) {
      await reader.cancel()
      throw Error('Metadata exceeds the review limit.')
    }
    value += decoder.decode(chunk.value, { stream: true })
  }
  return JSON.parse(value + decoder.decode())
}

async function reference(read, kind, name) {
  if (!validRef(name)) throw Error('The branch or tag name is invalid.')
  const path = name.split('/').map(encodeURIComponent).join('/')
  const row = await read('/git/ref/' + kind + '/' + path, true)
  if (row === null) return null
  if (row.ref !== 'refs/' + kind + '/' + name || !isSha(row.object?.sha))
    throw Error('GitHub returned a different reference. Check the spelling and case of the link.')
  return row.object
}

// Never infer a release's commit from target_commitish. It can still name a moving branch.
async function resolveSource(read, target, defaultBranch) {
  let { tag, ref, revision } = target
  let branch, object
  if (tag) {
    object = await reference(read, 'tags', tag)
    if (!object) throw Error('This tag was not found. Check its exact spelling and case on the release page.')
  } else if (ref) {
    const [head, tagged] = await Promise.all([reference(read, 'heads', ref), reference(read, 'tags', ref)])
    if (head && tagged) throw Error('A tag and branch share this name. Paste the release link or a full commit permalink.')
    if (!head && !tagged) throw Error('This tree name was not found. Copy a release link or full commit permalink.')
    if (tagged) tag = ref
    else branch = ref
    object = tagged || head
  } else if (!revision) {
    branch = defaultBranch
    object = await reference(read, 'heads', branch)
    if (!object) throw Error('No default branch was found. Check that the repository has a public commit.')
  }

  if (object) {
    // Lightweight tags point straight to a commit. Unwrap annotated tags one object at a time.
    for (let depth = 0; tag && object.type === 'tag'; depth++) {
      if (depth >= 4) throw Error('This tag has too many nested references. Paste a full commit permalink.')
      const annotated = await read('/git/tags/' + object.sha)
      if (annotated.sha !== object.sha || !isSha(annotated.object?.sha)) throw Error('GitHub returned a different tag object.')
      object = annotated.object
    }
    if (object.type !== 'commit') throw Error('This reference does not identify a commit. Paste a full commit permalink.')
    if (revision && revision !== object.sha)
      throw Error('The ' + (tag ? 'tag ' + tag : 'branch ' + branch) + ' points to ' + object.sha +
        '. It differs from your SHA. Check the release or paste the repository root to inspect only your SHA.')
    revision = object.sha
  }
  const commit = await read('/git/commits/' + revision)
  if (commit.sha !== revision || !isSha(commit.tree?.sha)) throw Error('The requested commit was not resolved.')
  return { tag, branch, revision, tree: commit.tree.sha }
}

async function releaseDetails(read, tag) {
  if (tag) {
    const row = await read('/releases/tags/' + encodeURIComponent(tag), true)
    if (row === null) return []
    if (row.tag_name !== tag || row.draft) throw Error('GitHub did not return a public release for this exact tag.')
    return [row]
  }
  const recent = await read('/releases?per_page=8')
  if (!Array.isArray(recent)) throw Error('GitHub did not return a release list.')
  return recent.filter(row => !row.draft).slice(0, 8)
}

export async function inspectRepository(input, revision = '', signal) {
  const target = reviewTarget(input, revision)
  const api = 'https://api.github.com/repos/' + target.repository
  const read = (path, optional) => metadata(api + path, signal, optional)
  const repo = await read('')
  if (!repo.full_name || repo.full_name.toLowerCase() !== target.repository || repo.private || !Number.isSafeInteger(repo.id))
    throw Error('Project identity changed. Review its current owner and URL.')
  const source = await resolveSource(read, target, repo.default_branch)
  const [tree, releases] = await Promise.all([
    read('/git/trees/' + source.tree), releaseDetails(read, source.tag)
  ])
  if (tree.truncated || tree.sha !== source.tree || !Array.isArray(tree.tree))
    throw Error('The file listing is incomplete. Review it in GitHub.')
  const entries = tree.tree.map(e => e.path).sort()
  const seen = new Set(entries.map(s => s.toLowerCase()))
  const signals = ['art','database','java','native','build.py','install.md','license','outpost.json','mod.json'].filter(s => seen.has(s))
  const coordinated = signals.some(k => ['database','java','native'].includes(k))
  const versions = releases.map(r => {
    const assets = r.assets || []
    return {
      id: String(r.id), tag: String(r.tag_name), preview: Boolean(r.prerelease),
      assetCount: assets.length, assetsTruncated: assets.length > 50,
      assets: assets.slice(0, 50).map(a => ({id:String(a.id),name:String(a.name),bytes:a.size,digest:a.digest||null}))
    }
  })
  return savedReference({
    format: 'outpost-github-intake/1', observedAt: new Date().toISOString(), id: String(repo.id), repository: repo.full_name,
    url: 'https://github.com/' + repo.full_name, branch: repo.default_branch, archived: repo.archived,
    revision: source.revision, tree: source.tree,
    ...(source.tag ? { sourceTag: source.tag } : source.branch ? { sourceBranch: source.branch } : {}),
    files: entries.slice(0, 200), fileCount: entries.length, filesTruncated: entries.length > 200,
    signals, releaseSample: versions, kind: coordinated ? 'operator review' : versions.length ? 'release review' : 'source review',
    status: 'private reference', ownerConfirmed: false, licenseReviewed: false, installable: false, gameplay: 'untested'
  })
}

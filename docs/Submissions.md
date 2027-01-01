# Submit a mod or collection

The registry links a public GitHub file to one reviewed release. Creators keep their original files and release history. A scan can flag an update for review. Only a separate, authorized publisher can add it to the signed catalog.

## Prepare your file

1. In **Mods → Creator tools**, export a complete project or collection. Include the creator’s credit and terms. For a collection, select the newest revision and choose which extras to suggest. Keep the underlying releases pinned. A standalone manifest needs a project wrapper from the editor.
2. Check that you may redistribute every included asset. The JSON itself will be public. Remove personal information and unpublished art. Keep game archives, scripts, executables and galaxy installation kits outside the submission.
3. Commit the UTF-8 JSON to a public GitHub repository you control. Use a plain relative path ending in `.json`. Each segment starts with a letter, digit or underscore and contains only those characters, dots or hyphens. Stay within 12 segments, 240 path characters and 2 MiB per export.
4. Keep the full published history. For an update, add one higher project version such as `1.0.1` or a higher integer collection revision. Preserve existing releases, credit, source and terms. Never replace an earlier file under its existing version.

## Make a proposal

Use Node.js 24 or later. Run these commands at the root of the [registry branch](https://github.com/SWG-Source/mods/tree/outpost-registry). Set `WEB` to an independently trusted local [Web Client checkout](https://github.com/SWG-Source/client-tools/tree/feature/jaffm-outpost/web-client) containing `outpost/registry-files.mjs`. The tool imports code from this directory. Never point it at a contributor’s checkout.

The examples below read existing starter exports. They write new local files and make no GitHub changes.

```sh
WEB=../client-tools/web-client

node tools/submissions.mjs propose --web "$WEB" \
  --repository SWG-Source/mods --ref outpost-registry \
  --path starters/projects/numeric-vitals.json \
  --kind project --id numeric-vitals --version 1.0.0 \
  --out numeric-vitals-review.json

node tools/submissions.mjs propose --web "$WEB" \
  --repository SWG-Source/mods --ref outpost-registry \
  --path starters/collections/pathfinder.json \
  --kind collection --id pathfinder --version 1 \
  --out pathfinder-review.json

node tools/submissions.mjs inspect numeric-vitals-review.json --web "$WEB"
```

For your own release, change the repository, path and expected fields. Use only one revision selector.

| Source | Selection |
| --- | --- |
| Default branch | Omit the selector. |
| Named branch or exact commit | `--ref BRANCH` or `--ref FULL_SHA`. Supply all 40 lowercase digits of the commit hash. |
| Named tag | `--tag TAG`. Annotated tags resolve to their commit. |
| Most recent published release | `--latest-release`. GitHub chooses the latest stable release. The tool resolves its tag. |
| Public release or commit link | Pass the full `https://github.com/OWNER/REPO/releases/tag/TAG` or `https://github.com/OWNER/REPO/commit/FULL_SHA` as `--repository` and omit the selector. |

The path must exist in the Git tree at the selected commit. A link to a release attachment cannot substitute for the exported JSON. The tool reads the public repository’s identity, exact source revision and file, then prints the owner, credit and terms for your review. Check those details against the original project. The optional `--kind`, `--id` and `--version` arguments stop the command if the export differs from your expectation.

Without `--out` the proposal goes to standard output. The review summary goes to standard error. Existing output files are never overwritten. Inspecting a proposal downloads the pinned source again and compares its size, SHA-256, format, ID and version. It reports the current GitHub owner and repository IDs. For a dependency check against the full catalog, [review the pull request](#review-a-pull-request).

## Request review

Open a pull request against `SWG-Source/mods` on `outpost-registry`. Include just the new record under `submissions/KIND-ID-VERSION.json`, following the [existing records](../submissions/). Describe who controls the repository, link the source and redistribution terms, and explain changed dependencies and compatibility. Name any required galaxy changes. Keep credentials, private evidence and signing materials out of the pull request.

## Review a pull request

Run from an independently trusted checkout of `SWG-Source/mods` on `outpost-registry` with Node.js 24 or newer. Set `WEB` to your trusted Web Client source, `PIN` to the independently confirmed publisher fingerprint and `PR` to the number of an [open registry pull request](https://github.com/SWG-Source/mods/pulls?q=is%3Apr+is%3Aopen+base%3Aoutpost-registry). Leave the contributor’s branch on GitHub. No checkout of their changes, GitHub token or signing key is needed.

```sh
WORK=$(mktemp -d) && node tools/publish.mjs review-pr "$PR" \
  --web "$WEB" --fingerprint "$PIN" --out "$WORK/candidate"
```

The command checks the signatures and fingerprint against the live catalog and file index. It pins the PR base and head, confirms the base holds that same signed release and accepts only new regular `submissions/KIND-ID-VERSION.json` files. Submit up to 256 records of at most 16 KiB each. Each upstream export can use up to 2 MiB and the batch can use up to 16 MiB. The publisher checks every new export and resolves dependencies and collection choices against the complete candidate, including other additions in the PR. It rechecks the PR before writing. Nothing is installed, signed, posted or merged.

On success, open the four files in `$WORK/candidate` and keep them private.

1. **pull-request.json** records the submitter, base and head commits, immutable source links, file digests, and GitHub owner and repository IDs. Compare the IDs with earlier review records. Confirm permission with the author and read the license. An account name or matching file hash alone cannot establish permission.
2. **catalog.json** and **files.json** contain the unsigned candidate. Compare them with the published `catalog` and `index` objects. Check credit, compatibility, release history, required dependencies and optional choices. Record gameplay evidence separately.
3. **review.json** records the exact additions and previous release digests. Match the PR head with GitHub again before handing it to the [publisher](Publishing.md). Any revision or registry change needs a fresh review.

Stop on any error. If GitHub limits requests, retry after the reported time. Split large batches across smaller PRs if they exhaust the public request allowance in one run. If the live release differs, refresh the trusted registry checkout and confirm the fingerprint independently. Retry with a new output directory. The [upstream scan](#check-for-upstream-changes) follows existing listings only.

## Check for upstream changes

Use an independently verified publisher public key. Set `PIN` to its independently confirmed SHA-256 fingerprint. The default local registry directory is `outpost/` next to `tools/`. It holds `public.pem`, `v1/catalog.json` and `v1/files.json`. Set `--registry DIR` for another local copy and `--public-key FILE` for an independently pinned public key. Use `--fingerprint SHA256` to require an exact match with your trusted copy of the publisher’s key fingerprint. Never take a replacement key from the proposal you are reviewing.

This command checks **every approved listing**. For starter files under `SWG-Source/mods/starters/` the scanner uses `outpost-registry` automatically. Each other source uses its own default branch. Pass `--ref` to override the branch for the entire pass.

```sh
node tools/submissions.mjs scan --web "$WEB" --fingerprint "$PIN"
```

For a mixed registry, limit each branch check to the matching repository. Omit `--ref` for its default branch, or replace it with `--latest-release` for a repository that publishes releases. The foreground monitor below checks this registry’s starter exports hourly.

```sh
node tools/submissions.mjs monitor --web "$WEB" \
  --repository SWG-Source/mods --ref outpost-registry --interval 60
```

The first pass runs immediately. Press Control+C to stop. No background job is installed. Each pass rereads the local signed catalog and file index. Refresh that pair together through your normal trusted publication workflow. A running monitor keeps its initial public key, checks sequence and history continuity and flags changed GitHub repository or owner IDs. Compare those IDs with your prior records on restart. Intervals are 5–1440 minutes between passes. Public GitHub reads need no token. Each pass resolves a repository once for all matching files.

| Status | Reviewer action |
| --- | --- |
| `unchanged` | The public bytes still match the latest approved export. An unrelated commit needs no new submission. |
| `candidate` | Inspect the reported commit and create a new proposal from its exact SHA. Check ownership and permissions again. |
| `held` | Resolve an identity, dependency, version, history or formatting conflict. Never overwrite an accepted record. |
| `unavailable` | Check public visibility, the selected branch or release, file path and network. For restricted access, respect the reported retry time. |
| `deferred` | GitHub limited this pass. Resume no earlier than the retry time. |

A single scan prints JSON and exits with 0 for completed reads, 2 for a report containing held, unavailable or deferred entries, and 1 for a command or registry error. Monitoring emits one JSON object per line. A failed lookup or signature check cannot change the library, publish a release or write to GitHub.

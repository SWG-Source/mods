# Publish a reviewed registry

The registry publishes two small signed files. The catalog supplies listing history and exact dependency pins. The file index ties each approved download to a GitHub commit and the SHA-256 of that catalog. Players fetch the reviewed JSON from its creator. This process never copies a game installation, runs contributed code or uploads a private signing key.

## Before reviewing a release

For an open contribution, [review the pull request by number](Submissions.md#review-a-pull-request) without a signing key. The commands below also support a publisher preparing a release from reviewed local records.

Work from the trusted `outpost-registry` branch of [SWG-Source/mods](https://github.com/SWG-Source/mods/tree/outpost-registry). Leave the legacy `master` branch alone. Use Node.js 24 or newer. Set `WEB` to the local [Web Client directory](https://github.com/SWG-Source/client-tools/tree/feature/jaffm-outpost/web-client) containing the registry reader. Both checkouts contain executable code. Review them independently of a submission. Read a proposed JSON file as data and never run commands or workflows from an untrusted pull request.

Set the following local shell variables before running the commands.

| Variable | Value |
| --- | --- |
| `WEB` | Trusted Web Client source directory |
| `PIN` | Independently confirmed lowercase SHA-256 of the publisher’s SPKI public key in DER format |
| `SUBMISSION` | Path to the reviewed [submission record](Submissions.md) |
| `WORK` | Existing private release directory outside the checkouts and web roots. Use a new one for each release |
| `KEY` | Private Ed25519 key file on the signing machine. Keep it outside all checkouts, drafts and release directories |

For an existing registry, confirm you are working on its latest published revision. An unexpected difference means you need to reconcile your checkout with the current release before continuing.

```sh
node tools/publish.mjs verify --web "$WEB" --fingerprint "$PIN" --live --audit
node tools/submissions.mjs inspect "$SUBMISSION" --web "$WEB"
```

The first command checks both signatures, the Web Client baseline and the association between the files. The `--live` option also verifies the current publisher URLs using the player’s feed reader. The `--audit` option fetches every listed file and checks its exact size, digest, format, identity and release history. Without these two options, verification reads the local release only.

Review the source repository and owner, credit, permissions, compatibility, release notes and every dependency. Compare them with the prior release. A valid signature identifies a publisher, while gameplay verification is separate. Keep unapproved archives, executable installers, server scripts, credentials and private previews out of the registry.

## Prepare and inspect the candidate

```sh
umask 077
node tools/publish.mjs prepare --web "$WEB" --fingerprint "$PIN" \
  --out "$WORK/draft" "$SUBMISSION"
```

Supply additional submission paths on the same command line to publish related changes together. Each input names a public immutable commit. To update an existing listing, provide one proposal per new version or revision. Preserve the complete published history, source, creator and terms. The publisher orders releases, resolves collection pins against the complete candidate, and rejects rewrites or reassignment. An existing bundled release can receive a reviewed download if its published data matches exactly.

Compare `draft/catalog.json` and `draft/files.json` with the previous release’s `catalog` and `index` objects. Review `draft/review.json`, including the previous digests, the publisher identity and every new record. Each signed envelope must fit in 2 MiB. A batch can review up to 256 documents and 16 MiB of upstream JSON. Large distribution archives belong with the creator.

A change to the Web Client listing or galaxy feature metadata can also use `--core FILE`. The document contains only the full `client` object and the complete `features` array. For any paired server and client release, check support with the galaxy operator and verify the delivery instructions and exact file revisions. Follow the Web Client’s [galaxy guide](https://github.com/SWG-Source/client-tools/blob/feature/jaffm-outpost/web-client/docs/outpost/Galaxy-files.md) before advertising a change.

## Sign and publish

After reviewing the exact candidate, set `APPROVAL` to the `approval` digest printed by that preparation. Keep this approval with the private review record. Check that the prior publication still matches the current branch.

```sh
node tools/publish.mjs sign --web "$WEB" --fingerprint "$PIN" \
  --draft "$WORK/draft" --approve "$APPROVAL" \
  --private-key "$KEY" --out "$WORK/signed"
```

The signer fetches the proposed sources again and rebuilds the candidate. It checks the recorded approval, both unsigned files, prior publication, descriptor and key. A mismatch stops the release. The output directory must be new. Use a private, single-link key file owned by the signing user with mode 0600 on Unix, or equivalent private ACLs on Windows.

1. Copy only `signed/catalog.json` and `signed/files.json` into `outpost/v1/` in a clean publication checkout. Preserve any previous signed copies outside the checkout.
2. Run `node tools/publish.mjs verify --web "$WEB" --fingerprint "$PIN" --audit`. Confirm the expected sequence and digests. Review the full Git diff. Include the approved submission records if they have not already landed.
3. Publish both files in one commit on the registry branch. Never include the private key, working directory, raw feedback database or unrelated changes. If the branch advanced, rebuild and review the candidate on the new base.
4. Check the remote Git revision. Run verification again with `--live --audit`. The two public URLs may update at slightly different times. Confirm both reach the intended release before announcing it.
5. If you run the [optional community service](Hosting.md), restart it with an immutable copy of the same verified snapshot. Check its health and origin.

A bad release needs a corrected higher sequence and new affected release versions. Never overwrite an existing version or move a signed file record to a different commit. A previously accepted client will reject a rollback. For a key change, distribute a new public key and fingerprint through an independently trusted channel. Keep an access-controlled backup of the original signing key.

## Start a separate galaxy registry

Generate your own key pair using `node "$WEB/outpost/host/sign.mjs" keygen --private-key "$KEY" --public-key "$WORK/public.pem"` on a trusted machine. Use the printed fingerprint for the new registry. Create a directory with `public.pem` and a `registry.json` based on the [connection document](../outpost/registry.json). Give it a unique ID, name, public key, and HTTPS addresses for the two signed files. The public key must be the SPKI PEM including the header and footer. Both signed files belong in the same URL directory. An optional `community` field may point to the public HTTPS catalog page.

Use `--registry DIR` on every publisher command for the new directory. Pass `--initialize` on **both** prepare and sign for the first publication only, before `v1/` exists. The first baseline is the bundled Web Client catalog. Create `v1/` and put the two signed outputs there. Verify the new release as above, then distribute the connection document and the fingerprint through separate channels.

Players can add a registry hosted on `raw.githubusercontent.com` using **Mods → Registries → Add registry**. Other trusted HTTPS origins require explicit [gateway configuration](https://github.com/SWG-Source/client-tools/blob/feature/jaffm-outpost/web-client/docs/outpost/Hosting.md). Registry verification covers the listed exports. A galaxy operator still controls any server installation and matching game files.

# JAFFM Outpost registry

This branch holds the Web Client’s mod catalog and release records. The [original archive collection](https://github.com/SWG-Source/mods/tree/master) stays on its own branch. Check each author’s terms before sharing their work.

## Find your starting point

- **Players** can [connect a Web Client](#connect-a-web-client) or [choose a collection](#start-with-a-collection).
- **Creators** can [submit a mod or collection](docs/Submissions.md) from a public GitHub project.
- **Reviewers** can [review a pull request without a signing key](docs/Submissions.md#review-a-pull-request), [check for upstream changes](docs/Submissions.md#check-for-upstream-changes) or [publish approved releases](docs/Publishing.md).
- **Galaxy operators** can [start a separate registry](docs/Publishing.md#start-a-separate-galaxy-registry) and [host community feedback](docs/Hosting.md).

## Connect a Web Client

Open **Mods → Registries → SWG Source** in a compatible Web Client. Connect to check for new listings and reviewed downloads. Choose **Review** on a file to inspect it directly. You can pause automatic checks and keep the last verified catalog.

The [connection file](outpost/registry.json) points to the [signed catalog](outpost/v1/catalog.json) and its [signed file index](outpost/v1/files.json). Both use the [same public key](outpost/public.pem). Confirm this SHA-256 fingerprint of the Ed25519 public key against an independent copy from the publisher.

```text
5de75d0f5be4752d3996d27899abd268c2f392bc3153780482268c226e06e305
```

A verified download matches the reviewed JSON at its exact GitHub revision. Check its requirements before applying it. Galaxy features such as Razor Crest POB also require a participating server and matching client files.

## Start with a collection

| Collection | What it includes | Optional extras |
| --- | --- | --- |
| [Field Kit](starters/collections/pilots-field-kit.json) | Numeric Vitals | Precision Target, Radar Compass |
| [Pathfinder](starters/collections/pathfinder.json) | Radar Compass | Precision Target |

From the Web Client, open **Mods → Collections**. Choose a collection, review its extras, then add it to a profile. If you have a JSON file, use **Open a shared setup**. A collection pins exact versions and leaves your current profile unchanged until you save.

[Numeric Vitals](starters/projects/numeric-vitals.json), [Precision Target](starters/projects/precision-target.json) and [Radar Compass](starters/projects/radar-compass.json) are original HUD manifests by Outpost contributors. Their project files carry their terms. They use the HUD interface in the [Web Client](https://github.com/SWG-Source/client-tools/tree/feature/jaffm-outpost/web-client). Players supply their own game files and build the client locally.

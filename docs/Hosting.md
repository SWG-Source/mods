# Optional community hosting

The registry can deliver signed metadata through GitHub by itself. Run a standalone Outpost service to add a browser catalog, feedback, counted downloads and seven-day rankings. Use Node.js 24 or newer, a trusted [Web Client checkout](https://github.com/SWG-Source/client-tools/tree/feature/jaffm-outpost/web-client) with `--files` support, and a dedicated service account. No game installation or extra packages are required.

## Start locally

Run these commands from the registry root. Set `WEB` to the absolute path of the trusted `web-client` directory. Set `RELEASE` to a fixed, read-only copy of the chosen release’s `outpost` directory. It must contain `public.pem`, `v1/catalog.json` and `v1/files.json`. Obtain `PIN`, the publisher’s lowercase SHA-256 fingerprint of the public key’s SPKI DER bytes, independently of that copy. Keep the signing key off the host.

```sh
umask 077
DATA="$HOME/outpost-community"
mkdir -m 700 "$DATA"
DB="$DATA/community.sqlite"
ORIGIN=http://127.0.0.1:8790

node hosting/registry.mjs start --web "$WEB" --release "$RELEASE" \
  --fingerprint "$PIN" --port 8790 --db "$DB" --origin "$ORIGIN"
```

Open [the local catalog](http://127.0.0.1:8790/outpost/). For a read-only catalog, omit both `--db` and `--origin`. Choose an unused port and keep it distinct from the player gateway. The wrapper calls `outpost/host/serve.mjs` on IPv4 loopback. The host loads a single signed snapshot at startup. It does not expose game sessions, personal libraries, gallery media or a signing endpoint.

Run the following in another shell with the same settings. Use the same two omissions for a read-only host.

```sh
node hosting/registry.mjs health --web "$WEB" --release "$RELEASE" \
  --fingerprint "$PIN" --port 8790 --db "$DB" --origin "$ORIGIN"
```

An exit code of zero and `"status":"ok"` confirm that the live catalog and file index match the verified release, the catalog interface is reachable and the reported hosting mode matches the command. Community mode also reads the totals without adding feedback or counting a transfer. The check always contacts loopback. It cannot confirm the public TLS connection or identify a particular database file from HTTP.

## Persistence and recovery

Keep the database and backups outside all checkouts and web roots. Use a directory owned by the service account with mode 0700 and ordinary files with mode 0600. On Windows restrict access to the service account. Protect the database, journal and backups together. They contain the site secret, pseudonymous choices and counters. Each database is bound to one exact origin, including the port. Use a fresh file when moving from local HTTP to public HTTPS.

Stop the service with Ctrl+C or SIGTERM and confirm it has exited. Set `BACKUPS` to an existing private backup directory. Choose fresh absolute filenames for each copy.

```sh
SNAPSHOT="$BACKUPS/community-$(date -u +%Y%m%dT%H%M%SZ).sqlite"
node hosting/copy-community.mjs "$ORIGIN" "$DB" "$SNAPSHOT"
```

The command checks the Outpost database type, schema, origin and SQLite integrity before and after copying. It refuses to overwrite a file. To recover, stop the host, retain the current database and its journals, and copy a known-good backup to a new path.

```sh
RESTORED="$DATA/restored.sqlite"
node hosting/copy-community.mjs "$ORIGIN" "$SNAPSHOT" "$RESTORED"
DB="$RESTORED"
```

Restart with the restored path and original origin. Run the health check and compare known listing totals before resuming traffic. A restore loses feedback recorded since the backup. If recovery fails, run without community options while you investigate. Monitor available space for the database and journal.

## Switch releases

Keep the current working code, signed release, verified fingerprint and backup. Review the next publication against the previously accepted sequence and immutable release history. Start it on a spare loopback port in read-only mode and run the matching health check. Stop that preview, stop the old process, then start the reviewed release on the original port using the same community database. Run health again.

If startup fails, return to the last working host and signed snapshot. After clients accept a new publication, publish corrections under a higher sequence and new release versions. Clients reject older signed histories. A replacement signing key needs a separately verified fingerprint and an explicit client trust change.

## Optional HTTPS

Use a dedicated, operator-controlled hostname and certificate on a designated host. Set `ORIGIN` to the exact HTTPS origin, for example `https://mods.example.org`, without a trailing slash, and choose a separate database for that origin. Keep the Outpost process on loopback.

Adapt the [Nginx example](../hosting/nginx.conf.example) to that hostname, certificate and standalone port. Never forward a player gateway or a private preview service. Keep cookies and browser tokens confined to the three community routes. Preserve response headers, omit sensitive logs and disable shared caching. Check the proxy configuration before enabling it. After deployment, verify both signed URLs through HTTPS, open Trending and confirm feedback works from the configured origin.

If community requests return HTTP 403, check the exact host and origin, first-party cookies and forwarded headers. For HTTP 503, inspect database permissions, disk space and service logs. See the [Web Client community guide](https://github.com/SWG-Source/client-tools/blob/feature/jaffm-outpost/web-client/docs/outpost/Community.md) for what the counters mean and how to handle request limits.

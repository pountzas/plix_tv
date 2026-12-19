# Plix LG webOS wrapper

Thin packaging layer for the shared Chrome 53 `apps/web-tv` build (minimum **webOS 4.0**, Chromium 53). Store submission via LG Seller Lounge is out of scope.

## App id

`appinfo.json` uses `tv.plix.app`. Change the `id` before a future store submission if you need a different reverse-domain package name.

## Prerequisites

1. [webOS TV CLI](https://webostv.developer.lge.com/develop/tools/cli-introduction) (`ares-package`, `ares-install`, `ares-launch`, `ares-setup-device`) installed locally — **not** in CI.
2. LG TV in **Developer Mode** (Developer Mode app from the LG Content Store). The dev session **expires periodically**; renew it in the Developer Mode app before sideloading again.
3. Device key and passphrase from Developer Mode — keep them **only** on your machine (`ares-setup-device`). Never commit keys, passphrases, or tokens to this repo.

## Build staged app (web-tv dist + webOS metadata)

```bash
cd apps/webos
npm ci
npm run stage
```

Output is written to `apps/webos/stage/` (`appinfo.json`, icons, `index.html`, and `webos-platform-bundle.js` for Back/media keys + LAN proxy wiring).

## Package `.ipk` (local only)

When `ares-package` is on your `PATH`:

```bash
npm run package:ipk
```

If the CLI is missing, the script exits successfully after staging and prints a skip message (same behavior expected in automation).

## Sideload to a TV

After `ares-setup-device` names your TV:

```bash
ares-install --device <name> apps/webos/dist-ipk/tv.plix.app_0.1.0_all.ipk
ares-launch --device <name> tv.plix.app
```

Magic Remote D-pad and OK need no extra registration. Back uses keycode **461** (`disableBackHistoryAPI` is set so Back is not handled as browser history).

## LAN TLS (pinned proxy)

The staged IPK includes a Node **JS service** (`services/pinned-lan-proxy/`) that listens on `http://127.0.0.1` and forwards to the paired LAN HTTPS server while checking the leaf certificate SHA-256 against `certSha256`. The web UI’s `secureFetch` / `openMedia` rewrite LAN HTTPS URLs to that loopback base. Pairing stores the pin at `plix.pairing.certSha256` (cleared on unpair / storage wipe). No certificate material is committed to the repo.

## Tests

CI and local runs validate `appinfo.json` and icon assets only:

```bash
npm run lint
npm run typecheck
npm test
```
# Plix Samsung Tizen wrapper

Thin W3C widget (`.wgt`) around the shared **Chrome 53** build from `apps/web-tv`. Targets **Tizen 4.0+** (`tv-samsung` profile).

## Build locally

```bash
npm ci
npm run prepare:icons   # 117×117 icon from apps/mobile/assets/icon.png
npm test
npm run build:stage     # web-tv legacy dist + platform bootstrap into staging/
npm run package:wgt     # needs Tizen CLI; set security profile via env or flag (below)
```

### Package `.wgt` (local)

`npm run package:wgt` calls `tizen package` against `staging/`. You must name the **Certificate Manager security profile** (not the placeholder in `config.xml`):

```bash
# either
set TIZEN_PROFILE=YourAuthorProfile   # Windows
export TIZEN_PROFILE=YourAuthorProfile # macOS/Linux
npm run package:wgt

# or
node scripts/package-wgt.mjs --profile YourAuthorProfile
# or
node scripts/package-wgt.mjs YourAuthorProfile
```

If the Tizen CLI is not on `PATH`, the script exits 0 with a skip message (same as CI).

`staging/` is the widget root (`config.xml`, `index.html`, legacy bundles, `js/platform-tizen.js`).

## Certificate placeholder

`config.xml` uses `PLACEHOLDER` for `tizen:application` `id` / `package`. When you create a Samsung **author** certificate in Certificate Manager, replace those with the package id from the certificate profile. Certificates, passphrases, and signing keys stay **off the repo**.

## Sideload on a TV (developer mode)

1. Install [Tizen Studio](https://developer.samsung.com/smarttv/develop/getting-started/setting-up-sdk/installing-tv-sdk.html) with **TV Extensions**.
2. Create an **author** certificate (Certificate Manager). Keep it local.
3. Enable **Developer mode** on the Samsung TV and note its IP.
4. `sdb connect <tv-ip>`
5. Run `npm run build:stage`, then either:
   - `tizen package -t wgt -s <your-profile> -- staging` and `tizen install -n Plix.wgt -t <device>` (names vary), or
   - `sdb install <path-to.wgt>`

Store submission and paid distributor certificates are out of scope.

## Platform script

`src/platform-tizen.ts` registers media and digit remote keys (batch or per-key fallback), exposes `PlixPlatform` on `window.__PLIX_PLATFORM__`, and implements `exitApp` / `getDeviceName`. `secureFetch` and `openMedia` rewrite paired LAN HTTPS URLs to a loopback proxy base stored at `plix.lan.proxyBaseUrl` after `window.plixLanProxyNative` starts the native pinned proxy (see [native/lan-pinned-proxy/README.md](native/lan-pinned-proxy/README.md)).

Mandatory system keys (arrows, Enter, Back) are **not** registered.
# Plix Web TV (shared)

Vite + React scaffold for Samsung Tizen and LG webOS HTML5 apps. Targets **Chrome 53** (Tizen 4 / webOS 4 minimum).

## Run in a desktop browser

1. Start the desktop media server sidecar (loopback `http://127.0.0.1:32400`).
2. From this directory:

```bash
npm ci
npm run dev
```

3. Open the Vite URL in a browser. Pairing and LAN HTTPS are handled in later issues; this scaffold uses the browser platform stub and `@plix/api` against loopback when you wire a token.

## Legacy build (Chrome 53)

Production builds use `@vitejs/plugin-legacy` with `targets: ['chrome 53']`, `core-js`, and `regenerator-runtime`. Runtime polyfills in `src/polyfills.ts` stub **AbortController** and **ResizeObserver** when missing.

**Limits on older TVs (from epic #204):**

- No `Proxy` in the engine — stay on React 18 and avoid dependencies that require `Proxy`.
- Avoid CSS Grid and flex `gap`; layout uses margins and inline-block/flex without `gap`.
- Codecs/containers are probed in `src/capabilities/detect.ts`; `mkv` is never advertised.

Verify legacy output after build:

```bash
npm run build
npm run verify:legacy
```

## Modules

| Path | Role |
| --- | --- |
| `src/theme/` | Colors, spacing, safe area (96×54 px), focus ring (2px, scale 1.05, glow 16) |
| `src/focus/` | Spatial focus helper (arrow-key navigation) |
| `src/keys/` | Tizen / webOS remote key map |
| `src/platform/` | `secureFetch`, storage, LAN cert pin helpers, loopback proxy URL rewrite; browser stub for dev/tests |
| `src/capabilities/` | `detectCapabilities` for playback profiles |
| `src/events/` | `subscribeDeviceEvents` (SSE with poll fallback) |
| `packages/plix-api` | Bearer-aware HTTP client (workspace package) |

## Tests

```bash
npm run typecheck
npm test
```
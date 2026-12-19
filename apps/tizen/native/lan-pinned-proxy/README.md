# Tizen pinned LAN proxy (native service)

Samsung TV WebKit cannot pin arbitrary LAN TLS certificates. The web UI calls `window.plixLanProxyNative.start({ upstreamBaseUrl, certSha256 })`, installed by `apps/tizen/src/install-plix-lan-proxy-native.ts`, which talks to this **native service** over HTTP:

| Endpoint | Purpose |
|----------|---------|
| `GET http://127.0.0.1:37654/v1/health` | Ready probe |
| `POST http://127.0.0.1:37654/v1/start` | JSON body `{ "upstreamBaseUrl", "certSha256" }` → `{ "proxyBaseUrl" }` |
| `POST http://127.0.0.1:37654/v1/stop` | Tear down the ephemeral loopback proxy |

The data plane listens on `http://127.0.0.1:<port>` and forwards to upstream `https://<lan-host>:32400` with leaf certificate SHA-256 verification and SNI `plix.local` (same rules as `apps/web-tv/src/platform/node/lanPinnedProxyServer.ts`).

## Build & package

1. Import `src/plix_lan_proxy_service.c` into a **Tizen Studio TV service** project (tv-samsung 4.0+), link OpenSSL, and build a `.tpk` with app id `PLACEHOLDER.lanpinnedproxy` (match `tizen-manifest.xml` placeholders to your signing profile).
2. Hybrid-pack the web `.wgt` with the service `.tpk`:

   ```bash
   tizen package -t wgt -s <profile> -k native/lan-pinned-proxy/build/lan-pinned-proxy.tpk -- staging
   ```

   `apps/tizen/scripts/package-wgt.mjs` passes `-k` automatically when `TIZEN_LAN_PROXY_TPK` or `native/lan-pinned-proxy/build/lan-pinned-proxy.tpk` exists.

3. Set `tizen:privilege` `application.launch` on the web widget (`apps/tizen/config.xml`) so the UI can start the service before the first LAN fetch.

## Emulator / simulator (dev)

When the native `.tpk` is not installed, run the Node dev control server (same HTTP API) on your PC:

```bash
cd apps/tizen
npx tsx scripts/lan-proxy-control-dev-server.ts
```

Point the Tizen Web Simulator at the packaged web widget; `installPlixLanProxyNative` reaches `127.0.0.1:37654` on the host.

## Device acceptance

Manual: sideload the hybrid `.wgt`, pair against a desktop server, confirm API/media via loopback proxy, rotate cert and confirm rejection. Record TV model + Tizen version in the PR.
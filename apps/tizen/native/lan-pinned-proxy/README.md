# Tizen pinned LAN proxy (native)

Samsung TV web apps cannot pin arbitrary LAN TLS certificates in WebKit. The shared web UI uses `window.plixLanProxyNative.start({ upstreamBaseUrl, certSha256 })` to obtain a loopback HTTP base URL (`http://127.0.0.1:<port>`) backed by a native HTTP proxy that verifies the upstream leaf certificate SHA-256 on every TLS handshake (same rules as `apps/web-tv/src/platform/node/lanPinnedProxyServer.ts` and Android `PlixPinnedTls.kt`).

LG webOS ships the Node JS service under `apps/webos/services/pinned-lan-proxy/`. Tizen needs an equivalent native module (C/C++ with OpenSSL/mbedTLS, or a Samsung Web API extension) that exposes the JavaScript bridge consumed from `apps/tizen/src/lan-proxy-tizen-bridge.ts`.

Do not commit certificates, keys, or tokens. Do not disable TLS verification without a pin.
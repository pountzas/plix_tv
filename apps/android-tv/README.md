# Plix TV — Android TV

Kotlin **Android TV application** (AGP + Compose for TV + Media3 + OkHttp) for **Slice 4**.

## Status (demoable)

`:android-tv` is an installable app (`applicationId` `tv.plix`) with:

- **LEANBACK_LAUNCHER** `MainActivity` — pairing → home browse → direct-play
- **OkHttp `PlixApi`** — `POST /api/pairing/complete` (`deviceKind = "tv"`), `GET /api/movies`, `POST /api/playback/session`
- **Prefs token store** wired into the HTTP client
- **Media3 ExoPlayer** (`Media3Player`) for `direct_play` URLs (typically `GET /stream/{id}`)
- **D-pad focus** on home cards via TV Material `Card` `onClick` (not mouse-style `clickable`)

Shared REST shapes: [`packages/api-spec/openapi.yaml`](../../packages/api-spec/openapi.yaml).

## Run

Default base URL is `http://10.0.2.2:32400` (emulator → host loopback). On a real TV/device, pass the desktop LAN URL once; a successful pair stores that host with the device id and token, and later launches reuse it. Stream requests send the bearer token. The token is kept in encrypted preferences and backup is off.

```bat
adb shell am start -n tv.plix/.MainActivity --es baseUrl http://192.168.x.x:32400
```

Build/install (set `ANDROID_HOME` or `local.properties` `sdk.dir`):

```bat
gradlew.bat :android-tv:assembleDebug
gradlew.bat :android-tv:installDebug
```

## Tests

```bat
gradlew.bat :android-tv:test
```

## Remaining limits

- No WebSocket / casting (Slice 5)
- No transcode / FFmpeg (Slice 6) — `transcode` sessions map to unsupported
- Pairing PIN entry is a basic text field (no on-screen D-pad number pad)
- Cleartext HTTP enabled for LAN media server only
- Banner is a placeholder shape drawable
- `minSdk` is **23** (required by Media3 ExoPlayer 1.9.4)

The Expo phone client lives under `apps/mobile/` — keep TV and phone apps separate.

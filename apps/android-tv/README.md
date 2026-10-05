# Plix TV — Android TV

Kotlin **Android TV** library (AGP + Compose for TV + Media3 UI) for **Slice 4**.

## Status (Slice 4)

- Gradle module `:android-tv` under this folder (included from the repo root).
- Pairing repository (`deviceKind = "tv"`), catalog `MovieDto`, session mapper (`direct_play` / `unavailable` / Slice 6 `transcode` stub).
- `FakeMediaPlayer` for tests; `Media3Player` seam until ExoPlayer is wired with an Android `Context`.
- Device-event parser seam for Slice 5 (no WebSocket yet).
- Compose TV `HomeScreen` / `PlayerScreen` (library only — no TV Activity/APK yet).

Shared REST shapes: [`packages/api-spec/openapi.yaml`](../../packages/api-spec/openapi.yaml).

## Tests

From the repo root (set `ANDROID_HOME` or `local.properties` `sdk.dir`):

```bat
gradlew.bat :android-tv:test
```

## Planned next

- TV app Activity / installable APK
- OkHttp `PlixApi` against the media server
- Real Media3 direct play of `GET /stream/{id}`
- Slice 5 casting over the device-event seam

The Expo phone client lives under `apps/mobile/` — keep TV and phone apps separate.

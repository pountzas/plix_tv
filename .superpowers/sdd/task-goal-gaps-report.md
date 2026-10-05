# Slice 4 goal-gaps report — demoable Android TV

**Branch:** `feat/slice-4-android-tv` (PR #5)  
**Date:** 2026-10-05  
**Goal:** pairs, browses with D-pad, direct-plays `/stream/:id`

## Status: DONE

All four gaps closed. `:android-tv:test` green; debug APK assembles.

## Gaps closed

### 1. Activity + installable application (LEANBACK)

- Converted `:android-tv` from `com.android.library` → `com.android.application`
- `applicationId` `tv.plix`, `minSdk` **23** (Media3 1.9.4 floor), `compileSdk`/`targetSdk` 35
- `AndroidManifest.xml`: `INTERNET`, leanback + optional touchscreen, cleartext for LAN HTTP,
  `MAIN` / `LEANBACK_LAUNCHER` → `MainActivity`
- `MainActivity` hosts Compose flow: Pairing → Home → Player
- Placeholder `tv_banner` drawable for TV launcher

### 2. OkHttp `PlixApi`

- `OkHttpPlixApi` implements `PlixApi` with OkHttp 4.12.0 + kotlinx.serialization
- Paths/fields match OpenAPI / mobile client:
  - `POST /api/pairing/complete` `{ pin, deviceName, deviceKind }` → `{ deviceId, token }`
  - `GET /api/movies` with `Authorization: Bearer <token>`
  - `POST /api/playback/session` `{ mediaId, mediaKind }` → session DTO
- Token via injected `TokenStore` (`PrefsTokenStore` in the Activity)
- TDD: `OkHttpPlixApiTest` with MockWebServer (RED stub → GREEN)

### 3. Real `Media3Player`

- `Media3Player(Context)` builds `ExoPlayer.Builder(context).build()`
- `load` → `MediaItem.fromUri` + `prepare` + `play`; `pause` / `resume` (`play`) / `seekTo`
- Wired from `MainActivity` player route; `FakeMediaPlayer` kept for unit tests
- Media3 version pinned **1.9.4**

### 4. D-pad focus on `HomeScreen`

- Removed `Modifier.clickable`
- `StandardCardContainer` + TV Material `Card(onClick = …, interactionSource = …)`
- First movie card receives initial focus via `FocusRequester`

## Tests

```
gradlew.bat :android-tv:test
gradlew.bat :android-tv:assembleDebug
```

Both **BUILD SUCCESSFUL**. Unit suites include prior Slice 4 tests plus `OkHttpPlixApiTest` (3 cases).

## Remaining limits

- No WebSocket / casting (Slice 5)
- No transcode / FFmpeg (Slice 6)
- Basic PIN text field (no on-screen number pad)
- Cleartext HTTP for LAN server; default base URL `http://10.0.2.2:32400` (override via intent `baseUrl`)
- Placeholder TV banner

## Commits / push

See git history on `feat/slice-4-android-tv` after this task’s commit(s). Push to `origin/feat/slice-4-android-tv` for PR #5.

## Evidence paths

- App module: `apps/android-tv/`
- README: `apps/android-tv/README.md`
- HTTP client: `apps/android-tv/src/main/java/tv/plix/api/OkHttpPlixApi.kt`
- Activity: `apps/android-tv/src/main/java/tv/plix/MainActivity.kt`
- Player: `apps/android-tv/src/main/java/tv/plix/player/Media3Player.kt`
- Home D-pad: `apps/android-tv/src/main/java/tv/plix/ui/HomeScreen.kt`

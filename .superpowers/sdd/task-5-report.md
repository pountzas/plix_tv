# Task 5 Report — Device events stub + Compose TV UI (Slice 4 Android TV)

**Branch:** `feat/slice-4-android-tv`  
**Commit:** `51ae282` — `feat(android-tv): add DeviceEventParser and Compose TV UI stubs`  
**Date:** 2026-10-05  
**Status:** DONE_WITH_CONCERNS  
**Scope:** Task 5 only — `DeviceEvent` / `parseDeviceEvent`, Compose TV `HomeScreen` + `PlayerScreen` stubs. No WebSocket. Module remains Kotlin JVM (no AGP; no `ANDROID_HOME` on agent host).

## What was implemented

- `DeviceEvent` sealed hierarchy: `Play` / `Pause` / `Resume` / `Seek` / `Stop`.
- `parseDeviceEvent(type, body)`: camelCase body fields (`sessionId`, `url`, `startPositionMs`, `positionMs`); unknown type → `null`.
- `HomeScreen`: JVM seam that builds a Movies row from `MovieDto` list; documents intended Compose for TV (`LazyRow` + `StandardCardContainer`).
- `PlayerScreen`: JVM seam over `MediaPlayer`; documents Media3 Compose (`PlayerSurface` / `AndroidView` + D-pad key dispatch).
- Pairing `deviceKind = "tv"` unchanged in `PairingRepository`.

## Files changed

| Path | Action |
|------|--------|
| `apps/android-tv/src/main/java/tv/plix/events/DeviceEvent.kt` | Created |
| `apps/android-tv/src/main/java/tv/plix/events/DeviceEventParser.kt` | Created |
| `apps/android-tv/src/test/java/tv/plix/events/DeviceEventParserTest.kt` | Created |
| `apps/android-tv/src/main/java/tv/plix/ui/HomeScreen.kt` | Created |
| `apps/android-tv/src/main/java/tv/plix/ui/PlayerScreen.kt` | Created |

## TDD evidence (RED → GREEN)

Skill: `C:/Users/nik/.cursor/skills/test-driven-development/SKILL.md`  
Script: `C:\Users\nik\Projects\cursor-shared-config\skills\test-driven-development\scripts\tdd-run.mjs`

### Cycle — Play `/stream/x` + unknown null

**RED:** `parseDeviceEvent` unresolved; compile failed as missing feature.

```text
ok: true, status: fail, expect: red
Unresolved reference 'parseDeviceEvent'
```

**GREEN:** parser + sealed events; both tests pass.

```text
ok: true, status: pass, expect: green
```

## Pre-commit checks

- `.\gradlew.bat :android-tv:test --tests tv.plix.events.DeviceEventParserTest` — **PASS** (2 tests)
- `.\gradlew.bat :android-tv:test` — **PASS** (full module; Tasks 1–4 + Task 5)

## Docs consulted

- Context7 `/androidx/androidx` — Compose for TV `StandardCardContainer`, `LazyRow`, `tv-material`
- Context7 `/websites/developer_android_media_media3` — `PlayerSurface`, `media3-ui-compose`, Android TV `AndroidView` + D-pad
- Slice 5 event JSON shape: `{ type, sessionId, url, startPositionMs }`

## Self-review

- Acceptance: `type = "Play"` url `/stream/x` → `DeviceEvent.Play`; unknown → `null`.
- No WebSocket / phone UI / FFmpeg / TMDB.
- Locked paths respected; `:android-tv:test` still JVM.

## Concerns

- **Compose is stubbed, not runnable:** No Android SDK / AGP on host; converting `:android-tv` would risk Tasks 1–4 JVM tests. UI files document real Compose TV + Media3 APIs and expose JVM seams (`rows` / `play`) for Slice 5.
- Real `@Composable` Home/Player needs AGP + `google()` Maven + Compose/TV Material deps.
- Pause/Resume/Seek/Stop parser branches untested beyond Play + unknown (brief only required those two).

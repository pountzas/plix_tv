# Task 3 Report — Session mapper (Slice 4 Android TV)

**Branch:** `feat/slice-4-android-tv`  
**Commit:** `04989d7` — `feat(android-tv): map playback session modes to PlaybackDecision`  
**Date:** 2026-10-05  
**Status:** DONE  
**Scope:** Task 3 only — `mapSession` JSON mode → `PlaybackDecision`; absolute URL for `direct_play`; `unavailable` reason passthrough; `transcode` → `Unsupported("slice6")`. No MediaPlayer / UI / events.

## What was implemented

- `PlaybackMode` enum with `fromJson` for snake_case JSON (`direct_play`, `unavailable`, `transcode`).
- `PlaybackDecision` sealed: `DirectPlay(url)`, `Unavailable(reason)`, `Unsupported(reason)`.
- `mapSession(jsonMode, url, reason, baseUrl)` with exhaustive `when` on `PlaybackMode`.
- Relative stream paths prefixed with `baseUrl` (trailing slash stripped).

## Files changed

| Path | Action |
|------|--------|
| `apps/android-tv/src/main/java/tv/plix/playback/PlaybackMode.kt` | Created |
| `apps/android-tv/src/main/java/tv/plix/playback/SessionMapper.kt` | Created |
| `apps/android-tv/src/test/java/tv/plix/playback/SessionMapperTest.kt` | Created |

## TDD evidence (RED → GREEN)

Skill: `C:/Users/nik/.cursor/skills/test-driven-development/SKILL.md`  
Command: `.\gradlew.bat :android-tv:test --tests <filter>`

### Cycle 1 — direct_play absolute URL

**RED:** stub returned `Unavailable("not_implemented")`; assertion failed.

```text
SessionMapperTest > directPlayBuildsAbsoluteUrl() FAILED
    org.opentest4j.AssertionFailedError at SessionMapperTest.kt:10
BUILD FAILED
1 test completed, 1 failed
```

**GREEN:** `PlaybackMode.DirectPlay` → resolve relative URL against `baseUrl`.

```text
BUILD SUCCESSFUL
```

### Cycle 2 — unavailable + file_not_found

**RED:** `Unavailable` branch still `error("not implemented")`.

```text
SessionMapperTest > unavailableMapsFileNotFoundReason() FAILED
    java.lang.IllegalStateException at SessionMapperTest.kt:15
BUILD FAILED
```

**GREEN:** `PlaybackDecision.Unavailable(reason ?: "unavailable")`.

```text
BUILD SUCCESSFUL
```

### Cycle 3 — transcode → Unsupported("slice6")

**RED:** `Transcode` branch still `error("not implemented")`.

```text
SessionMapperTest > transcodeMapsToUnsupportedSlice6() FAILED
    java.lang.IllegalStateException at SessionMapperTest.kt:21
BUILD FAILED
```

**GREEN:** `PlaybackDecision.Unsupported("slice6")`.

```text
BUILD SUCCESSFUL
```

## Pre-commit checks

- `.\gradlew.bat :android-tv:test --tests tv.plix.playback.SessionMapperTest` — **PASS** (3 tests)
- `.\gradlew.bat :android-tv:test` — **PASS** (pairing + catalog + session mapper)

## Self-review

- JSON mode string is `direct_play` (not camelCase).
- Exhaustive `when` on `PlaybackMode` includes `Unavailable` and `Transcode` stub (`Unsupported("slice6")`).
- Locked paths only; no MediaPlayer / UI / events (Tasks 4–5).

## Concerns

- Unknown JSON modes throw (`error("Unknown playback mode")`) — no dedicated `PlaybackDecision` yet; fine until API expands.
- `direct_play` with null/blank URL throws `IllegalArgumentException`; callers should treat as unavailable if needed later.

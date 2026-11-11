# Task 1 Report — Pairing repository (Slice 4 Android TV)

**Branch:** `feat/slice-4-android-tv`  
**Date:** 2026-10-05  
**Status:** DONE  
**Scope:** Task 1 only — minimal Kotlin JVM Gradle module `:android-tv`, `PlixApi` + `PairingRepository` with `FakePlixApi` / `FakeTokenStore` TDD. No catalog/session/player/UI.

## What was implemented

- Root Gradle multi-project (`settings.gradle.kts`, `build.gradle.kts`, Gradle Wrapper 8.11.1) including `:android-tv` → `apps/android-tv`.
- Kotlin JVM module (no Android plugin / no emulator) so `./gradlew :android-tv:test` runs on the JVM.
- `PairingComplete` + `PlixApi.completePairing(pin, deviceName, deviceKind)` matching Slice 1/OpenAPI field names.
- `PairingRepository.pair(pin)` calls API with `deviceKind = "tv"` and saves `token` via `TokenStore`.
- Test fakes: `FakePlixApi`, `FakeTokenStore`.

## Files changed

| Path | Action |
|------|--------|
| `settings.gradle.kts` | Created — includes `:android-tv` at `apps/android-tv` |
| `build.gradle.kts` | Created — Kotlin JVM plugin 2.0.21 |
| `gradlew` / `gradlew.bat` / `gradle/wrapper/*` | Created — Gradle 8.11.1 wrapper |
| `.gitignore` | Updated — `.gradle/`, `**/build/`, `local.properties` |
| `apps/android-tv/build.gradle.kts` | Created — Kotlin JVM + coroutines + JUnit Platform |
| `apps/android-tv/src/main/java/tv/plix/api/PlixApi.kt` | Created |
| `apps/android-tv/src/main/java/tv/plix/pairing/TokenStore.kt` | Created |
| `apps/android-tv/src/main/java/tv/plix/pairing/PairingRepository.kt` | Created |
| `apps/android-tv/src/test/java/tv/plix/pairing/FakePlixApi.kt` | Created |
| `apps/android-tv/src/test/java/tv/plix/pairing/FakeTokenStore.kt` | Created |
| `apps/android-tv/src/test/java/tv/plix/pairing/PairingRepositoryTest.kt` | Created |

## TDD evidence (RED → GREEN)

Command (from repo root):

```text
./gradlew :android-tv:test --tests tv.plix.pairing.PairingRepositoryTest
```

(Windows: `.\gradlew.bat :android-tv:test --tests tv.plix.pairing.PairingRepositoryTest`)

### RED

`PairingRepository.pair` left empty (no API call / no token save).

```text
PairingRepositoryTest > pair_callsApiWithDeviceKindTv_andSavesToken() FAILED
    org.opentest4j.AssertionFailedError at PairingRepositoryTest.kt:10

BUILD FAILED
1 test completed, 1 failed
```

Assertion failure (missing feature), not a compile/setup error.

### GREEN

Implemented `pair` to call `completePairing(..., deviceKind = "tv")` and `tokenStore.save(result.token)`.

```text
> Task :android-tv:test
BUILD SUCCESSFUL in 5s
4 actionable tasks: 4 executed
```

1 test passed.

## Pre-commit checks

- `.\gradlew.bat :android-tv:test --tests tv.plix.pairing.PairingRepositoryTest` — **PASS** (GREEN above).

## Self-review

- Locked paths from the plan for Task 1 are covered; catalog/session/player/UI left for later tasks.
- JSON/DTO names `deviceId` / `token` / `deviceKind` match Slice 1 mobile client and the brief.
- Module path supports `:android-tv:test` filter via `projectDir = apps/android-tv`.
- JVM-only unit tests; no Android instrumentation or Expo.
- Fake API is a seam at `PlixApi`; no real HTTP yet (correct for this task).

## Concerns

1. **Not a full Android TV app yet** — Kotlin JVM library only. Later tasks that need Compose/Media3 will need the Android Gradle Plugin + SDK. Current setup is intentional for Task 1.
2. **`deviceName` defaults to `"Android TV"`** — not specified in the brief; only `deviceKind = "tv"` was required. Easy to override via constructor.
3. **Prior `.superpowers/sdd/task-1-report.md` content** was from Slice 3 Expo Task 1; this file now documents Slice 4 Task 1.

# Task 2 Report — Catalog (Slice 4 Android TV)

**Branch:** `feat/slice-4-android-tv`  
**Date:** 2026-10-05  
**Status:** DONE  
**Scope:** Task 2 only — `MovieDto` kotlinx.serialization decode + list JSON mapping; `PlixApi.listMovies` + `FakePlixApi` extension. No session mapper / player / UI / events.

## What was implemented

- `@Serializable data class MovieDto(id, title, year, libraryId)` with Slice 1 JSON field names.
- `decodeMovieDto` / `decodeMovieList` via `Json.decodeFromString`.
- `PlixApi.listMovies(): List<MovieDto>`; `FakePlixApi` accepts optional `movies` list.
- Gradle: `kotlin("plugin.serialization")` 2.0.21 + `kotlinx-serialization-json:1.7.3` (matches Kotlin 2.0.21).

## Files changed

| Path | Action |
|------|--------|
| `build.gradle.kts` | Updated — serialization plugin 2.0.21 apply false |
| `apps/android-tv/build.gradle.kts` | Updated — serialization plugin + json dep |
| `apps/android-tv/src/main/java/tv/plix/api/Dto.kt` | Created — `MovieDto`, decode helpers |
| `apps/android-tv/src/main/java/tv/plix/api/PlixApi.kt` | Updated — `listMovies()` |
| `apps/android-tv/src/test/java/tv/plix/api/MovieDtoTest.kt` | Created |
| `apps/android-tv/src/test/java/tv/plix/api/PlixApiCatalogTest.kt` | Created |
| `apps/android-tv/src/test/java/tv/plix/pairing/FakePlixApi.kt` | Updated — `listMovies` |

## TDD evidence (RED → GREEN)

Skill: `C:/Users/nik/.cursor/skills/test-driven-development/SKILL.md`  
Command (repo root): `.\gradlew.bat :android-tv:test --tests <filter>`

### Cycle 1 — single MovieDto decode

**RED:** `decodeMovieDto` stub returned empty `MovieDto`; assertion failed on title.

```text
MovieDtoTest > decodeMovieDto_mapsSlice1JsonFields() FAILED
    org.opentest4j.AssertionFailedError at MovieDtoTest.kt:12
BUILD FAILED
1 test completed, 1 failed
```

**GREEN:** `@Serializable` + `Json.decodeFromString`.

```text
BUILD SUCCESSFUL
```

### Cycle 2 — list JSON mapping + PlixApi.listMovies

**RED:** `decodeMovieList` returned `emptyList()`; size assertion failed.

```text
MovieDtoTest > decodeMovieList_mapsSlice1JsonArray() FAILED
    org.opentest4j.AssertionFailedError at MovieDtoTest.kt:23
BUILD FAILED
1 test completed, 1 failed
```

**GREEN:** `Json.decodeFromString<List<MovieDto>>`; `PlixApi.listMovies` + Fake; catalog test passes.

```text
.\gradlew.bat :android-tv:test
BUILD SUCCESSFUL
```

## Pre-commit checks

- `.\gradlew.bat :android-tv:test` — **PASS** (4 tests: pairing + 2 MovieDto + catalog).

## Self-review

- Locked path `Dto.kt` used; JSON names `id`/`title`/`year`/`libraryId` match Slice 1.
- Extended Task 1 `FakePlixApi` / `PlixApi`; no parallel HTTP stack.
- Session mapper / player / UI / events left for Tasks 3–5.

## Concerns

- No real HTTP `PlixApi` yet — list mapping is JSON decode + Fake seam (correct for this slice).
- `kotlinx-serialization-json:1.7.3` chosen for Kotlin 2.0.21 (not latest 1.12 which targets newer Kotlin).

# Task 2 Review — Catalog (Slice 4 Android TV)

**Reviewer role:** task-scoped gate only (spec + quality)  
**Scope:** `eb5b229` → `fffb24e` (`feat(android-tv): add MovieDto catalog decode and listMovies`)  
**Brief:** `.superpowers/sdd/task-2-brief.md`  
**Report:** `.superpowers/sdd/task-2-report.md`  
**Gate log:** `.superpowers/sdd/verify-gate-task-2.log`  
**Diff package:** `.superpowers/sdd/review-package-task-2.diff`  
**Date:** 2026-10-05

---

## Verdicts

| Gate | Verdict |
|------|---------|
| **Spec** | **PASS** |
| **Quality** | **PASS** |

No blockers. No should-fix items required before Task 3.

---

## Spec checklist

| Requirement | Evidence | Status |
|-------------|----------|--------|
| `@Serializable data class MovieDto(id, title, year, libraryId)` | `apps/android-tv/src/main/java/tv/plix/api/Dto.kt` | Met |
| JSON field names identical to Slice 1 (`id`, `title`, `year`, `libraryId`) | Kotlin property names match `apps/desktop/src/api/types.ts` `MovieDto`; kotlinx.serialization default encoding uses those names | Met |
| Decode test: `{"id":"m1","title":"Heat","year":1995,"libraryId":"l1"}` → title `Heat`, year `1995` | `MovieDtoTest.decodeMovieDto_mapsSlice1JsonFields` | Met |
| TDD with fakes | Report RED→GREEN cycles; `FakePlixApi` extended with `movies` | Met |
| List endpoint mapping | `decodeMovieList` + `PlixApi.listMovies()` + `PlixApiCatalogTest` | Met |
| No Expo / phone layouts | Diff touches only `apps/android-tv/**`, root Gradle serialization plugin, and task report | Met |
| MovieDto serializable as in brief | `@Serializable` + `kotlin("plugin.serialization")` 2.0.21 + `kotlinx-serialization-json:1.7.3` | Met |
| Slice 4 adapted gate ends `GATE PASSED` | `verify-gate-task-2.log`: `:android-tv:test` BUILD SUCCESSFUL; desktop `npm test` 12/12; final line `GATE PASSED` | Met |

### Out of scope (correctly excluded)

Session mapper, player, UI, events, real HTTP `PlixApi` — left for later tasks per brief/report. Not charged as gaps.

---

## Gate evidence

From `verify-gate-task-2.log` (HEAD `fffb24e`, BASE `eb5b229`):

1. `./gradlew :android-tv:test` — **BUILD SUCCESSFUL** (4 actionable tasks up-to-date; suite includes pairing + MovieDto + catalog).
2. `apps/desktop` `npm test` / vitest — **3 files / 12 tests passed**.
3. Terminal status: **`GATE PASSED`**.

---

## Diff summary (production + tests)

| Path | Role |
|------|------|
| `build.gradle.kts` | Serialization plugin 2.0.21 `apply false` |
| `apps/android-tv/build.gradle.kts` | Plugin + `kotlinx-serialization-json:1.7.3` |
| `apps/android-tv/src/main/java/tv/plix/api/Dto.kt` | `MovieDto`, `decodeMovieDto`, `decodeMovieList` |
| `apps/android-tv/src/main/java/tv/plix/api/PlixApi.kt` | `listMovies(): List<MovieDto>` |
| `apps/android-tv/src/test/java/tv/plix/api/MovieDtoTest.kt` | Single + list JSON decode |
| `apps/android-tv/src/test/java/tv/plix/api/PlixApiCatalogTest.kt` | Fake catalog seam |
| `apps/android-tv/src/test/java/tv/plix/pairing/FakePlixApi.kt` | Optional `movies` list; implements `listMovies` |
| `.superpowers/sdd/task-2-report.md` | Implementer report (rewritten for this task) |

---

## Quality review

### Strengths

- **Boundary parse:** External JSON is decoded into a named `MovieDto` at the edge (`decodeMovieDto` / `decodeMovieList`), matching type-system discipline for untyped wire data.
- **Contract lock:** Field names and Heat/1995 fixture match Slice 1 / brief exactly; list decode asserts all four fields.
- **Seam reuse:** Extended Task 1 `PlixApi` / `FakePlixApi` instead of a parallel HTTP or catalog client.
- **Scoped change:** No UI, Expo, or desktop feature churn beyond the required sanity gate.
- **Dependency choice:** Serialization JSON `1.7.3` aligned with Kotlin `2.0.21` (report correctly avoids newer kotlinx.serialization that targets newer Kotlin).

### Findings

**Blockers:** none.

**Should-fix:** none.

**Nits (non-blocking):**

1. **`PlixApiCatalogTest` does not re-decode at the API boundary.** It builds `movies` via `decodeMovieList`, injects them into `FakePlixApi`, and asserts `listMovies()` returns that list. Real list JSON → API mapping is proven by `decodeMovieList_mapsSlice1JsonArray`; the catalog test only proves the Fake seam. Acceptable while there is no HTTP implementation (report already notes this). When a real client lands, map response body through `decodeMovieList` (or equivalent) under test.
2. **Single-item decode test asserts only `title` / `year`.** Matches the brief literally; list test already covers `id` / `libraryId`. Optional hardening only.
3. **`FakePlixApi` remains under `tv.plix.pairing` while serving catalog.** Consistent with Task 1 placement; fine for now. Consider `tv.plix.api` (or a shared testfixtures package) if the fake keeps growing past pairing.

### Architecture / maintainability

- `Dto.kt` owns DTO + decode helpers; `PlixApi` owns the catalog port — clear split, no god module.
- Default `Json` (strict keys) is appropriate for Slice 1 parity; do not turn on `ignoreUnknownKeys` without an explicit contract change.
- No Expo / phone layout leakage.

### Testing / TDD

- Report documents two RED→GREEN cycles with failing assertion evidence, then full `:android-tv:test` green.
- Gate re-ran android-tv tests + desktop sanity; both green.

---

## Spec vs report consistency

Report claims match the diff: serialization plugin/deps, `MovieDto` + decode helpers, `listMovies` + Fake extension, tests present, scope excludes session/player/UI. Concerns about “no real HTTP yet” and kotlinx.serialization version pin are accurate and not defects for this task.

---

## Recommendation

**Approve Task 2.** Proceed to Task 3 (session mapper). No required follow-ups before merge of this task’s commit into the slice flow.

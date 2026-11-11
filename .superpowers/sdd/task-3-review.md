# Task 3 Review — Session mapper (Slice 4 Android TV)

**Reviewer role:** task-scoped gate only (spec + quality)  
**Scope:** `fffb24e` → `04989d7` (`feat(android-tv): map playback session modes to PlaybackDecision`)  
**Brief:** `.superpowers/sdd/task-3-brief.md`  
**Report:** `.superpowers/sdd/task-3-report.md`  
**Gate log:** `.superpowers/sdd/verify-gate-task-3.log`  
**Diff package:** `.superpowers/sdd/review-package-task-3.diff`  
**Date:** 2026-10-05

---

## Verdicts

| Gate | Verdict |
|------|---------|
| **Spec** | **PASS** |
| **Quality** | **PASS** |

No blockers. No should-fix items required before Task 4.

---

## Spec checklist

| Requirement | Evidence | Status |
|-------------|----------|--------|
| JSON mode string `direct_play` (snake_case) | `PlaybackMode.fromJson("direct_play")` → `DirectPlay`; test uses `"direct_play"` | Met |
| Absolute URL join for relative stream path | `resolvePlaybackUrl` + `directPlayBuildsAbsoluteUrl`: `http://10.0.0.8:32400` + `/stream/abc` | Met |
| `unavailable` + reason passthrough | `unavailableMapsFileNotFoundReason` → `PlaybackDecision.Unavailable("file_not_found")` | Met |
| `transcode` → `Unsupported("slice6")` until Slice 6 | `transcodeMapsToUnsupportedSlice6` | Met |
| Exhaustive `when` on mode | `when (PlaybackMode.fromJson(jsonMode))` covers `DirectPlay` / `Unavailable` / `Transcode` | Met |
| TDD RED→GREEN for all three branches | Report cycles 1–3 with failing assertion / `IllegalStateException`, then BUILD SUCCESSFUL | Met |
| No Expo / phone layouts | Diff is only `apps/android-tv/**/playback/*` (3 files) | Met |
| Slice 4 adapted gate ends `GATE PASSED` | `verify-gate-task-3.log`: `:android-tv:test` BUILD SUCCESSFUL; desktop `npm test` 12/12; final line `GATE PASSED` | Met |

### Signature note

Brief sketches `mapSession(jsonMode, url, reason)` without `baseUrl`; locked Step 1 test and implementer API correctly add `baseUrl` so absolute join is possible. Treat as implied by the fixture, not a miss.

### Out of scope (correctly excluded)

MediaPlayer, UI, events, real HTTP session client, Expo — left for later tasks. Not charged as gaps.

---

## Gate evidence

From `verify-gate-task-3.log` (HEAD `04989d7`, BASE `fffb24e`):

1. `./gradlew :android-tv:test` — **BUILD SUCCESSFUL** (4 actionable tasks up-to-date).
2. `apps/desktop` `npm test` / vitest — **3 files / 12 tests passed**.
3. Terminal status: **`GATE PASSED`**.

---

## Diff summary (production + tests)

| Path | Role |
|------|------|
| `apps/android-tv/src/main/java/tv/plix/playback/PlaybackMode.kt` | `PlaybackMode` enum + `fromJson`; `PlaybackDecision` sealed |
| `apps/android-tv/src/main/java/tv/plix/playback/SessionMapper.kt` | `mapSession` + private `resolvePlaybackUrl` |
| `apps/android-tv/src/test/java/tv/plix/playback/SessionMapperTest.kt` | direct_play / unavailable / transcode (3 tests) |

---

## Quality review

### Strengths

- **Clear domain types:** Mode enum (wire) vs sealed decision (app) keeps JSON snake_case at the edge and typed outcomes for callers.
- **Exhaustive mapping:** Enum `when` with no `else` — compiler-enforced completeness for known modes.
- **Contract lock:** Brief fixtures mirrored exactly (`direct_play` absolute URL, `file_not_found`, `Unsupported("slice6")`).
- **Scoped change:** No player/UI/Expo; absolute URL helpers stay private to the mapper.
- **URL join hygiene:** Trailing slash stripped on `baseUrl`; leading `/` on path handled; absolute `http(s):` pass-through present.

### Findings

**Blockers:** none.

**Should-fix:** none.

**Nits (non-blocking):**

1. **Absolute URL path untested** — `resolvePlaybackUrl` returns `http://` / `https://` as-is, but only the relative-prefix case is asserted. Optional hardening; not required by locked Step 1.
2. **Unknown JSON modes throw** — `fromJson` uses `error("Unknown playback mode")`. Report already flags this; fine until the API expands. Prefer a dedicated `Unsupported`/`Unavailable` later if wire can send new modes without a client bump.
3. **`direct_play` with null/blank URL throws** — `require` is strict; callers may later want `Unavailable` instead. Documented in report concerns; acceptable for this slice.
4. **Default reason `"unavailable"` when reason is null** — Reasonable fallback; brief only required passthrough of `file_not_found`.

### Architecture / maintainability

- `PlaybackMode` + `PlaybackDecision` colocated is fine at this size; split only if decisions grow beyond session mapping.
- Pure function `mapSession` — easy to unit-test, no Android framework deps.
- No Expo / phone layout leakage.

### Testing / TDD

- Report documents three RED→GREEN cycles with concrete failure evidence, then full module green.
- Gate re-ran android-tv tests + desktop sanity; both green.

---

## Spec vs report consistency

Report claims match the diff: three playback files, snake_case modes, absolute join, unavailable reason, transcode stub `"slice6"`, exhaustive `when`, no player/UI. Concerns about unknown modes and blank URL are accurate and not defects for this task.

---

## Recommendation

**Approve Task 3.** Proceed to Task 4. No required follow-ups before continuing the slice flow.

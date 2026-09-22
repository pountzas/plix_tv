# Task 2 Review — Parse SxxExx episode names

**Reviewer:** SDD review (read-only)  
**Plan:** `docs/plans/2026-09-19-slice-1-windows-desktop.md` — Task 2  
**Diff range:** `b311c4c` → `bcf82b6c380a9e0788d7434a056ab5c2c011dbbc`  
**Sources:** `review-package-task-2.diff`, HEAD `filename.rs` / `tests/filename.rs`, `verify-gate-task-2.log`, `task-2-report.md` (claims cross-checked where possible)

---

## Spec Compliance ✅

| Requirement | Status |
|-------------|--------|
| Task 1 movie tests retained (`parses_movie_title_and_year`, `parses_movie_folder_style_name`) | ✅ |
| `parses_show_season_episode` for `The.Bear.S02E04.mkv` → `The Bear`, S2, E4 | ✅ |
| Separate `returns_unrecognized_for_random_file` | ✅ (`vacation_photos_2023.zip`) |
| `SxxExx` / case-insensitive `s`/`e` tried **before** movie parsers | ✅ (order in `parse_media_file_name`) |
| Locked `ParsedEpisode` / `ParsedMediaName::Episode` unchanged | ✅ |
| Public seam `parse_media_file_name` via `media_core` re-exports | ✅ |
| No `unwrap` / `expect` in `media-core` | ✅ (grep clean; uses `.ok()?` only) |
| TDD cycles per plan (episode test, then unrecognized) | ✅ (report + green tests; see ⚠️) |

### ⚠️ Spec-adjacent gaps (non-blocking for Slice 1 Task 2)

- Plan Step 3 calls out **both** `SxxExx` and `sxxexx`; implementation is case-insensitive, but tests only assert uppercase `S02E04`. A one-line lowercase fixture would lock that contract.
- No explicit regression that a name matching **both** dot-year movie and episode (e.g. `Show.2024.S02E04.mkv`) resolves as **Episode**; behavior follows from branch order but is untested.
- Task 2 scope is minimal by design; no tests for space/underscore separators in show title beyond dots (implementation trims `.` / space / `_` before title join — reasonable, undocumented by tests).

---

## Strengths

- **Clear precedence:** Episode branch runs before paren-year and dot-year movie parsers, matching the plan’s conflict rule.
- **Consistent show title normalization:** Dot-separated show segment uses the same “split on `.`, join with space” idea as dot-style movies.
- **Focused diff:** Only `filename.rs` and integration tests; no scope creep into probe/db/desktop.
- **Integration tests at the public API:** Assertions go through `parse_media_file_name`, not private helpers.
- **Verification gate:** Workspace and `media-core` tests pass at expected HEAD (see below).

---

## Issues

### Critical

_None._

### Important

1. **`?` inside the scan loop short-circuits the whole parser**  
   In `parse_sxxexx_episode`, `parse::<u16>().ok()?` returns `None` from the **entire** function when digit parsing fails, instead of `continue` to the next `s` candidate. For typical release names (single trailing `SxxExx`) this is fine; for paths with an earlier accidental `S` + digits + `E` + digits that fail `u16` parse, a valid later `S02E04` would never be considered. Prefer `if let Ok(season) = ...` / `continue` on failure.

2. **TDD Cycle B “red” was not a behavior gap**  
   `task-2-report.md` documents RED on `returns_unrecognized_for_random_file` while still using `The.Bear.S02E04.mkv` (already an episode). That failure was a **wrong expectation/fixture**, not missing production logic. The final test (`vacation_photos_2023.zip`) is correct; the red→green narrative for Cycle B overstates test-driven discovery for unrecognized paths.

### Minor

- **First-match `SxxExx`:** Left-to-right scan returns the first valid pattern, not necessarily the rightmost (common in scene names). Acceptable for Task 2’s single fixture; document or test if product expects trailing episode token only.
- **Byte indexing on `stem`:** Loop uses `stem.len()` and byte indices; safe for ASCII filenames in tests, but mixed UTF-8 show titles could make slicing fragile. Slice 1 likely ASCII-only; note for later.
- **Report claims:** Nested explore agent IDs and per-test `tdd-run` JSON were not re-executed in this review; gate log confirms final test outcomes.

---

## Assessment

Implementation satisfies Task 2 acceptance: the plan’s tests pass, types and API match the locked contract, episode parsing precedes movies, and library code avoids `unwrap`. The verification gate at HEAD is **GATE PASSED** (Rust workspace + `media-core` 4/4, Tauri check, desktop tsc/vitest/smoke after retries). No need to re-run the suite for this review.

Quality is good for a minimal slice, with one robustness nit (`?` in the loop) and thin test coverage around case folding and movie/episode precedence. Neither blocks Task 3 if treated as follow-up hardening.

**Verification gate:** PASS at `bcf82b6c` — `cargo test --workspace`, `cargo test -p media-core` (4/4 filename tests), `cargo check` (desktop Tauri), desktop `tsc` + `npm test`, Tauri dev smoke (Vite + Rust finished).

**Task quality:** **Approved**

# Task 1 Review — Parse movie file names

**Reviewer:** task-scoped gate (read-only)  
**Diff:** `345e245` → `b311c4c94a31209029c3e17f5aced140e1c14810`  
**Spec:** `docs/plans/2026-09-19-slice-1-windows-desktop.md` (Task 1)

### Spec Compliance (✅ + ⚠️)

**Verdict: Compliant.** Task 1 deliverables match the slice plan.

| Requirement | Status |
|-------------|--------|
| `crates/media-core/src/filename.rs` with locked types + `parse_media_file_name` | ✅ Matches locked-type block (lines 106–133) |
| `crates/media-core/tests/filename.rs` integration tests at public seam | ✅ |
| `lib.rs`: `pub mod filename` + re-exports | ✅ (see ⚠️) |
| Cycle A: `parses_movie_title_and_year` — `Dune.Part.Two.2024.mkv` → `Dune Part Two`, 2024 | ✅ |
| Cycle B: `parses_movie_folder_style_name` — `Dune Part Two (2024).mkv` | ✅ |
| Task 2 SxxExx / episode parsing | ✅ Not required; no episode tests |
| Scope: filename parse only | ✅ No probe/DB/server/desktop changes in diff |

⚠️ **Notes (non-blocking):**

- Task 1 file list says `pub use filename::parse_media_file_name` only; implementation also re-exports `LibraryKind`, `ParsedMovie`, `ParsedEpisode`, and `ParsedMediaName`. That matches the **spec’s own test imports** (`use media_core::{parse_media_file_name, ParsedMediaName, ParsedMovie}`) and the locked-type contract—slightly broader than the one-line bullet, not a functional gap.
- TDD red/green evidence lives in `.superpowers/sdd/task-1-report.md`, not in the diff; cycles align with spec Steps 1–5.

### Strengths

- **Public seam only:** Tests call `parse_media_file_name` via the `media_core` crate; no testing of private helpers.
- **Locked types upfront:** `LibraryKind`, `ParsedEpisode`, and `ParsedMediaName` are in place for Tasks 2+ without rename drift.
- **Library-crate hygiene:** No `unwrap`/`expect`; fallible paths use `Option` and `?` on `Option` chains. No `Result` surface yet, so `thiserror` is correctly omitted.
- **Minimal movie logic:** Paren-year tried before dot-year; year bounded to 1900–2100; empty title rejected for paren style.
- **Non-tautological tests:** Real filename strings and full `ParsedMediaName::Movie` equality—not re-stating parser internals.

### Issues (Critical / Important / Minor)

**Critical:** None.

**Important:** None.

**Minor:**

1. **Dot-style parser:** `parse_dot_style_movie` does not reject an all-whitespace title (paren path does). Unlikely for spec inputs; worth aligning when hardening later.
2. **Paren pattern:** Requires literal ` (` before year; `Title(2024)` without space will not match folder-style rule (spec sample uses space).
3. **Gate / HEAD mismatch:** Verify gate ran on commit `a7be92d`; tree was restored as `b311c4c` with the same three files. Diff matches on-disk sources at review time; gate evidence still applies to this code.

### Assessment

Implementation satisfies Task 1: both required movie formats parse correctly, types and function signature match the locked contract, and integration tests exercise the exported API only. Episode parsing correctly remains `Unrecognized` until Task 2.

**Verification gate:** **GATE PASSED** (`.superpowers/sdd/verify-gate-task-1.log`) — `cargo test --workspace`, `cargo test -p media-core` (2/2 filename tests), `cargo check` src-tauri, `tsc`, `npm test`, and Tauri dev smoke (Vite ready + Rust finished) all succeeded. Post-gate note documents Task 0 tree race and `b311c4c` restore; code under review matches that restore.

**Task quality:** **Approved**

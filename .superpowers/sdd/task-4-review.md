# Task 4 Review — SQLite libraries repo

**Reviewer:** task-scoped gate (read-only)  
**Diff:** `392b7bae9715fc0260db6e7038fb62f59ed267d4` → `f1bd7542b572c3238c02cdf9b804fc0d30ca8b46`  
**Spec:** `docs/plans/2026-09-19-slice-1-windows-desktop.md` (Task 4)  
**Nested explore (FK risk):** [SQLite FK default](774aedfc-ac48-403a-8461-ad6698735b6e)

**Spec verdict: Compliant.** Libraries insert/list, `LibraryRecord`, full Slice 1 migration tables, and `DbError`/`thiserror` match the plan; no Task 5 catalog/progress APIs.

### Spec Compliance ✅ + ⚠️

| Requirement | Status |
|-------------|--------|
| `LibraryRecord` `{ id, name, kind: LibraryKind, path }` | ✅ Uses `media_core::LibraryKind` |
| `insert_library` / `list_libraries` on `&SqlitePool` → `Result<…, DbError>` | ✅ |
| Test `insert_then_list_libraries`: temp file DB; movies library name `Films`; path `C:\Media\Movies` | ✅ |
| `001_init.sql` tables: libraries, movies, shows, seasons, episodes, media_files, video_streams, audio_streams, subtitle_streams, playback_progress | ✅ |
| `thiserror` in `media-db` | ✅ `DbError` |
| No `unwrap` in library `src/` | ✅ Grep clean; tests use `.expect` only |
| No catalog/progress APIs (Task 5) | ✅ Only `error` + `libraries` modules |
| TDD for insert/list; migration schema = config exception | ⚠️ RED/GREEN claimed in `task-4-report.md` only (not in diff); migration present as schema |
| Files: `migrations/001_init.sql`, `libraries.rs`, `tests/repos.rs` (+ needed `error.rs` / `Cargo.toml` / `lib.rs`) | ✅ Scope limited to `media-db` + lockfile |

⚠️ **Notes (non-blocking):**

- Report explore id (`7377dbc1-…`) ≠ gate explore id (`bda06525-…`); claims otherwise match HEAD/deps/tests.
- `lib.rs` module doc still mentions “catalog” ahead of Task 5 — foreshadowing from locked tree, not an API leak.

### Strengths

- **Minimal seam:** One public test exercises real SQLite migrate + insert + list; no tautology.
- **Clean kind mapping:** Exhaustive `LibraryKind` ↔ `"movies"` / `"tv"` with `InvalidLibraryKind` on bad rows.
- **Schema ready for Task 5+:** FK `REFERENCES`, nullable movie/episode on `media_files`, `index_n` for stream index — without implementing catalog APIs.
- **Constraints:** `thiserror`, `?` error propagation, no panics in `src/`.

### Issues (Critical / Important / Minor)

**Critical:** None.

**Important:** None.

**Minor:**

1. **Test tempdir leak:** `std::mem::forget(dir)` keeps the DB path alive; fine for one test, but a `TempDb` guard holding both `TempDir` and `SqlitePool` would avoid intentional leaks when more repo tests land.
2. **TDD artifacts:** Red/green evidence lives only in the unverified task report; gate confirms green at HEAD.
3. **Production pool hygiene (forward-looking):** sqlx 0.9 sqlite defaults `foreign_keys=ON` on `SqliteConnectOptions` ([explore](774aedfc-ac48-403a-8461-ad6698735b6e)); keep that path (or `.foreign_keys(true)`) for app pools in later tasks.

### Assessment

Task 4 delivers the libraries repository and Slice 1 init schema as specified. Diff stays inside `media-db` (plus `Cargo.lock`); catalog/progress deferred correctly.

**Verification gate:** **GATE PASSED** (`.superpowers/sdd/verify-gate-task-4.log`) — HEAD `f1bd7542…`, BASE `392b7bae…`; `cargo test --workspace`, `cargo test -p media-db` (`insert_then_list_libraries` ok), `cargo test -p media-core`, `cargo check` src-tauri, desktop `tsc` + `npm test`; Tauri dev **skipped** (desktop/src-tauri unchanged vs BASE). Log is UTF-16 with PowerShell NativeCommandError noise on cargo stderr; tail confirms pass.

**Task quality:** **Approved**

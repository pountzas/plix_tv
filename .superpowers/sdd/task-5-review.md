# Task 5 Review — Catalog + progress repos

**Reviewer:** task-scoped gate (read-only)  
**Diff:** `f1bd7542b572c3238c02cdf9b804fc0d30ca8b46` → `4460effaef844aa64b664d2e96fa519e1bd0b2df`  
**Spec:** `docs/plans/2026-09-19-slice-1-windows-desktop.md` (Task 5)  
**Nested explore (show-tree atomicity):** [upsert_show_tree txn](0e53ef35-d9c3-45ff-a4aa-a6cceec40024)

**Spec verdict: Compliant.** Planned upsert/get movie, upsert_show_tree, put/get progress, Heat/show-tree/12345ms cycles, `DbError`/`thiserror`, no `.unwrap()`, and no `scan_library` all match; scope stays in `media-db`.

### Spec Compliance ✅ + ⚠️

| Requirement | Status |
|-------------|--------|
| `upsert_movie` / `get_movie` on `&SqlitePool` → `Result<…, DbError>` | ✅ |
| Test Heat title `"Heat"` year `1995` then get | ✅ `upsert_then_get_movie_heat` |
| `upsert_show_tree(show, season, episode)` | ✅ |
| `put_progress` / `get_progress` with `12345` ms | ✅ `put_then_get_progress_12345_ms` |
| Files: `catalog.rs`, `progress.rs`, tests in `repos.rs` | ✅ (+ `lib.rs` re-exports) |
| `thiserror` / `DbError` | ✅ Existing `error.rs`; `?` from sqlx |
| No `.unwrap()` in `src/` | ✅ Grep clean (`.unwrap_or` only for i64 clamp) |
| No `scan_library` (Task 6) | ✅ Absent from crates |
| TDD cycles A/B/C | ⚠️ RED/GREEN claimed in `task-5-report.md` only (unverified); gate confirms green at HEAD |
| Plan interface list omits `get_show` / `get_season` / `get_episode` | ⚠️ Extra getters for tree fetch — justified, not a leak |

⚠️ **Notes (non-blocking for spec):**

- Report explore id (`e4cd3951-…`) ≠ gate explore id (`57638b1e-…`); HEAD/SHA/tests otherwise align.
- Progress table has no FK to `media_files` (schema from Task 4); free-form `media_id` is intentional for now.

### Strengths

- **Tight scope:** Diff is four `media-db` files only (`catalog.rs`, `progress.rs`, `lib.rs`, `repos.rs`); desktop/src-tauri untouched.
- **Real SQLite seams:** Three integration tests hit migrate + upsert/get with concrete Heat / The Bear S02E04 / 12345 ms fixtures — no mocks.
- **Upsert semantics:** `ON CONFLICT(id) DO UPDATE` (and progress `ON CONFLICT(media_id)`) match scan-friendly re-entry for Task 6.
- **Record shapes:** Movie/Show/Season/Episode records mirror `001_init.sql` columns cleanly; public re-exports stay small.

### Issues (Critical / Important / Minor)

**Critical:** None.

**Important:**

1. **`upsert_show_tree` is not transactional**
   - File: `crates/media-db/src/catalog.rs` (~74–117) — three sequential `.execute(pool)` calls
   - Issue: Shows, then seasons, then episodes autocommit independently. Mid-sequence failure (FK mismatch, constraint error) leaves a partial tree.
   - Why it matters: Task 6 `scan_library` will call this under real probe/parse failure paths; orphan show/season rows corrupt catalog integrity.
   - Fix: `let mut tx = pool.begin().await?;` … execute on `&mut *tx` … `tx.commit().await?` (or equivalent sqlx 0.9 transaction API).
   - Evidence: [explore](0e53ef35-d9c3-45ff-a4aa-a6cceec40024)

**Minor:**

1. **`put_progress` silent `u64` → `i64` clamp:** `progress.rs:10` uses `i64::try_from(position_ms).unwrap_or(i64::MAX)` — not a panic `.unwrap()`, but overflows saturate instead of returning `DbError`. Prefer map-to-error if overflow is ever reachable.
2. **`get_progress` drops negative rows:** `progress.rs:30` `and_then(|v| u64::try_from(v).ok())` turns corrupt/negative DB values into `None` (same as missing). Acceptable for Slice 1; document or error later.
3. **TDD artifacts:** Red/green evidence lives only in the unverified task report; gate confirms green at HEAD.
4. **Tempdir leak:** `std::mem::forget` in `temp_pool` (carried from Task 4); fine for four tests, still worth a `TempDb` guard later.

### Assessment

Task 5 delivers the planned catalog and progress repository APIs with matching TDD tests and clean media-db-only scope. One Important integrity fix (wrap `upsert_show_tree` in a transaction) should land before Task 6 scan writes trees under failure paths.

**Verification gate:** **GATE PASSED** (`.superpowers/sdd/verify-gate-task-5.log`) — HEAD `4460eff…`, BASE `f1bd754…`; `cargo test --workspace`, `cargo test -p media-db` (4/4 incl. Heat, show tree, progress), `cargo test -p media-core`, `cargo check` src-tauri, desktop `tsc` + `npm test`; Tauri dev **skipped** (desktop/src-tauri unchanged vs BASE) — OK.

**Task quality:** **Needs fixes**

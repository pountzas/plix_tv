# Task 5 fix review — `upsert_show_tree` transaction

**Reviewer:** task-scoped fix gate (read-only)  
**Diff:** `4460effaef844aa64b664d2e96fa519e1bd0b2df` → `964b46e9c6434ed6ad232e888ca15eba7223ea3a`  
**Prior review:** `.superpowers/sdd/task-5-review.md` (Important #1)  
**Fix report:** `.superpowers/sdd/task-5-fix-report.md`

## Fix verdict

**Accepted.** The fix is minimal, matches the requested remedy, and is backed by a regression test that failed under the old autocommit behavior and passes with the transaction.

### Important finding fixed?

**Yes.** Original Important #1 — three sequential `pool.execute` autocommits could leave orphan show/season rows when a later insert failed.

**Evidence in fix:**

- `crates/media-db/src/catalog.rs`: `pool.begin().await?` → all three inserts use `.execute(&mut *tx)` → `tx.commit().await?` before `Ok(())`.
- On any `?` error before commit, the sqlx 0.9 `Transaction` is dropped without commit (implicit rollback), so show/season/episode writes are all-or-nothing.
- `upsert_show_tree_rolls_back_when_episode_insert_fails`: valid library/show/season setup, episode with bogus `season_id` triggers FK failure after show+season would have committed in the old code; asserts `Err` and `get_show` → `None`.

Existing happy-path test `upsert_show_tree_lands_show_season_episode` still exercises commit success (5/5 `media-db` tests per gate).

### New Critical / Important

**Critical:** None.

**Important:** None introduced by this diff. Scope is two files only (`catalog.rs`, `tests/repos.rs`); no API or Task 6 leakage.

**Notes (non-blocking, fix scope):**

- Rollback test asserts show absence only (not `get_season`); sufficient for the stated integrity concern.
- `assert!(!err.to_string().is_empty())` is a weak error check; acceptable for integration seam.
- Carried Task 5 minors (tempdir `forget`, progress i64 clamp) unchanged — not re-opened per fix charter.

### Strengths

- **Surgical diff:** Eight production lines + one focused test; no unrelated churn.
- **TDD claim credible:** RED/GREEN documented in fix report; gate confirms 5/5 including rollback test.
- **Task 6 readiness:** Partial show trees on probe/parse failure paths are no longer a catalog integrity hole for `scan_library` callers.

### Assessment

Important #1 from Task 5 review is resolved. Task 5 catalog/progress work plus this fix is suitable to proceed toward Task 6 without blocking on show-tree atomicity.

**Verification gate:** **GATE PASSED** (`.superpowers/sdd/verify-gate-task-5-fix.log`) — HEAD `964b46e…`, BASE `4460eff…`; `cargo test --workspace`, `cargo test -p media-db` (5/5 incl. rollback), `cargo test -p media-core`, `cargo check` src-tauri, desktop `tsc` + `npm test`; Tauri dev **skipped** (desktop/src-tauri unchanged vs BASE) — OK.

**Task quality:** **Approved**

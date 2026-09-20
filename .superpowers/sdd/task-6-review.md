# Task 6 Review — `scan_library`

**Reviewer:** task-scoped gate (read-only)  
**Diff:** `964b46e9c6434ed6ad232e888ca15eba7223ea3a` → `107cf4804bc2d09e4580112a16ec3160505fa4e1`  
**Spec:** `docs/plans/2026-09-19-slice-1-windows-desktop.md` (Task 6)  
**Nested explore (`media_files` / probe persist):** [scan vs media_files](6e294d37-b611-43ae-9396-1cfd9b2740a0)

**Spec verdict: Compliant** (with documented plan-vs-cycle signature). Walk / FakeProbe / parse / movie+TV upsert / Heat + The Bear tests / `ScanSummary` fields / fixtures under `media-core/tests/fixtures` all match Task 6.

### Spec Compliance ✅ + ⚠️

| Requirement | Status |
|-------------|--------|
| Files: `scan.rs`, `tests/scan.rs`, fixtures Heat + The Bear S02E04 | ✅ Empty `.mkv` under `tests/fixtures/lib/...` |
| Walk `*.mkv` / `*.mp4` / `*.avi` (recursive) | ✅ `is_video_extension` + `collect_video_files_rec` |
| Parse names via `parse_media_file_name` | ✅ |
| Probe each file (`FakeProbe` empty streams in tests) | ✅ Called; errors map to `ScanError::Probe` |
| Upsert movie / show tree | ✅ Via `Catalog` → test `DbCatalog` → `media_db::upsert_*` |
| `ScanSummary { files_seen, movies_upserted, episodes_upserted }` | ✅ Struct present; movies/episodes asserted |
| Test `scan_movies_library_upserts_heat` → Heat 1995, `movies_upserted == 1` | ✅ + `get_movie` title/year |
| Separate TV test The Bear S02E04 | ✅ `scan_tv_library_upserts_the_bear_s02e04`, `episodes_upserted == 1` |
| Plan signature `scan_library(pool: &SqlitePool, library: &LibraryRecord, probe)` | ⚠️ **plan-vs-cycle** — implemented as `scan_library(catalog: &C, library: &ScanLibrary, probe)` + `Catalog` trait |
| TDD RED→GREEN cycles A/B | ⚠️ Claimed in `task-6-report.md` only (unverified); gate confirms green at HEAD |

⚠️ **Notes (non-blocking for Task 6 compliance):**

- **plan-vs-cycle:** Plan pins `SqlitePool` + `LibraryRecord` in `media-core`. `media-db` already depends on `media-core` (`LibraryKind`, etc.), so a runtime `media-core → media-db` edge would be a crate cycle. Implementer introduced `Catalog` + `ScanLibrary` and kept `media-db` / `sqlx` as **dev-dependencies** for integration tests only. Observable behavior (walk → probe → parse → upsert) matches; public signature does not. Do not treat as missing upsert behavior — label as intentional seam vs plan text.
- Report explore id ≠ gate explore id; HEAD/SHA/tests otherwise align.
- Probe `ProbeResult` is discarded after success (plan Step 1 uses empty streams; no Task 6 step persists streams/`media_files`).

### Strengths

- **Correct layering under cycle pressure:** Scan logic stays in `media-core` as the plan’s file tree requires; persistence is abstracted without pulling sqlx into the library crate.
- **Real SQLite integration tests:** Heat / The Bear fixtures + migrate + `get_*` assertions exercise the full adapter path, not an in-memory fake catalog.
- **Stable deterministic IDs:** `stable_movie_id` / show / season / episode helpers make upserts and test lookups reproducible.
- **Tight diff:** Seven paths, desktop/src-tauri untouched; gate skip of `tauri dev` justified.
- **Clean error mapping:** IO / probe / catalog paths use `thiserror`; no `.unwrap()` in `scan.rs` `src/`.

### Issues (Critical / Important / Minor)

**Critical:** None.

**Important:**

1. **No writer for `media_files` (or streams) anywhere yet — Slice gap, not a Task 6 checklist miss**
   - Files: `scan.rs` `Catalog` (upsert movie/tree only); repo has no `INSERT INTO media_files`
   - Issue: Task 6 plan steps only require catalog upserts; Task 8’s stream test inserts `file1` manually. Slice goal still needs scan→path for play.
   - Why it matters: After Task 6, browsing Heat works in DB but nothing records filesystem paths for `GET /stream/:id`.
   - Fix: Not required to reopen Task 6 acceptance; track an explicit follow-up (extend `Catalog` / media-db repo) before Play UI. Evidence: [explore](6e294d37-b611-43ae-9396-1cfd9b2740a0)

**Minor:**

1. **`files_seen` never asserted** in either scan test — counters exist but only upsert counts are checked.
2. **Kind/parse mismatches silently skipped** (`_ => {}`) after probe + `files_seen++` — fine for Slice 1; no unrecognized/mismatch counter.
3. **Duplicate record types** (`CatalogMovie` vs `MovieRecord`, etc.) — cost of the seam; acceptable; keep fields aligned.
4. **`CatalogError` / `ScanError::Catalog` are stringly** — loses `DbError` structure across the adapter.
5. **TDD artifacts:** Red/green evidence lives only in the unverified task report; gate confirms green at HEAD.
6. **Tempdir leak:** `std::mem::forget` in test `temp_pool` (same pattern as earlier tasks).

### Assessment

Task 6 delivers the planned scanner behavior and both TDD integration tests. The Catalog/`ScanLibrary` signature is a justified **plan-vs-cycle** deviation, not a missing feature. The Important note is a Slice-level `media_files` ownership hole for later tasks, not a Task 6 acceptance failure.

**Verification gate:** **GATE PASSED** (`.superpowers/sdd/verify-gate-task-6.log`) — HEAD `107cf480…`, BASE `964b46e…`; `cargo test --workspace` (media-core scan 2/2 + filename/probe; media-db 5/5), `cargo check` src-tauri, desktop `tsc` + `npm test`; Tauri dev **skipped** (desktop/src-tauri unchanged vs BASE) — OK.

**Task quality:** **Approved**

# Task 6 — `scan_library`

## Status

**DONE_WITH_CONCERNS** — observable behavior matches the plan (walk video files, FakeProbe, parse, upsert movie/TV); public signature uses `Catalog` + `ScanLibrary` instead of `(&SqlitePool, &LibraryRecord)` to avoid a `media-core` → `media-db` crate cycle.

## Cycle avoidance

- `scan.rs` lives in `media-core` with a `Catalog` trait (`upsert_movie` / `upsert_show_tree`).
- Runtime deps: no `media-db` / `sqlx` on `media-core`.
- Integration tests: `media-db` (+ `sqlx` / `tokio` / `tempfile`) as **dev-dependencies** only; `DbCatalog` adapter calls `media_db::upsert_*`.
- Migrations in tests: `sqlx::migrate!("../media-db/migrations")`.

## TDD

| Cycle | Phase | Command | Result |
|-------|-------|---------|--------|
| A Movies Heat | **RED** | `tdd-run … cargo test -p media-core --test scan scan_movies_library_upserts_heat --expect red` | `status: fail`, `exitCode: 101` — stub `movies_upserted == 0` vs `1` |
| A Movies Heat | **GREEN** | same `--expect green` | `status: pass`, `exitCode: 0` |
| B TV The Bear | **RED** | `tdd-run … scan_tv_library_upserts_the_bear_s02e04 --expect red` | `status: fail`, `exitCode: 101` — TV branch stubbed; `episodes_upserted == 0` vs `1` |
| B TV The Bear | **GREEN** | same `--expect green` | `status: pass`, `exitCode: 0` |

Tests live in **`media-core`** (`--test scan`), not media-db.

## Suite

`cargo test --workspace` — media-core (filename 5 + probe 2 + scan 2) and media-db (5) all green.

## Commit

- **SHA:** `107cf4804bc2d09e4580112a16ec3160505fa4e1`
- Not pushed. Not amended.

## Nested

- Explore (composer-2.5-fast): [92781566-27b0-45e4-b69f-95eda8c9fd7e](92781566-27b0-45e4-b69f-95eda8c9fd7e)
- Docs-researcher (after cargo add): [45e2759e-765e-4c6d-887a-a362c51aa203](45e2759e-765e-4c6d-887a-a362c51aa203)

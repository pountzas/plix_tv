# Task 5 — Catalog + progress repos

## Scope

`upsert_movie` / `get_movie`, `upsert_show_tree` (+ get_show/season/episode for fetch), `put_progress` / `get_progress` on SQLite. No `scan_library` (Task 6).

## TDD

| Cycle | Phase | Command | Result |
|-------|-------|---------|--------|
| A Movie Heat | **RED** | `tdd-run … upsert_then_get_movie_heat --expect red` | `status: fail`, `exitCode: 101` — stub upsert no-op + `get_movie` None failed `assert_eq!` |
| A Movie Heat | **GREEN** | same `--expect green` | `status: pass`, `exitCode: 0` |
| B Show tree | **RED** | `tdd-run … upsert_show_tree_lands_show_season_episode --expect red` | `status: fail`, `exitCode: 101` — stub upsert no-op; gets returned None |
| B Show tree | **GREEN** | same `--expect green` | `status: pass`, `exitCode: 0` |
| C Progress 12345ms | **RED** | `tdd-run … put_then_get_progress_12345_ms --expect red` | `status: fail`, `exitCode: 101` — stub put no-op + get None |
| C Progress 12345ms | **GREEN** | same `--expect green` | `status: pass`, `exitCode: 0` |

## Tests

- `cargo test -p media-db` — 4 pass (`insert_then_list_libraries`, Heat, show tree, progress)
- `cargo test --workspace` — media-core + media-db green

## Commit

- **SHA:** `4460effaef844aa64b664d2e96fa519e1bd0b2df`
- Not pushed. Not amended.

## Nested

- Explore (composer-2.5-fast): `e4cd3951-3983-4c09-938f-89df8491d7da`
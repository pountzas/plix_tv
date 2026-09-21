# Task 4 — SQLite libraries repo

## Scope

`insert_library` / `list_libraries` on SQLite via SQLx; `001_init.sql` with all Slice 1 tables; no catalog/progress (Task 5).

## TDD

| Phase | Command | Result |
|-------|---------|--------|
| **RED** | `tdd-run.mjs … insert_then_list_libraries --expect red` | `status: fail`, `exitCode: 101` — stub insert no-op + empty list failed `assert_eq!` |
| **GREEN** | same `--expect green` | `status: pass`, `exitCode: 0` |

## Tests

- `cargo test -p media-db` — 1 pass (`insert_then_list_libraries`)
- `cargo test --workspace` — media-core filename/probe still green; media-db green

## Commit

- **SHA:** `f1bd7542b572c3238c02cdf9b804fc0d30ca8b46`
- Not pushed. Not amended.

## Deps

- sqlx `0.9.0` (`runtime-tokio`, `sqlite`, `migrate`, `macros`), thiserror `2.0.20`, media-core path; dev: tokio, tempfile

## Nested

- Explore (composer-2.5-fast): `7377dbc1-88ea-43a9-b9b3-829fcc17c0cc`
- Docs-researcher (sqlx): `2c4c98c1-8e22-4dd0-853e-d4a88982727f`

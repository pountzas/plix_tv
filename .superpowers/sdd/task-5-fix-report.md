# Task 5 fix — `upsert_show_tree` transaction

**Finding:** Important #1 in `task-5-review.md` — three autocommit executes left partial trees on mid-sequence failure.

## TDD

| Phase | Test | Result |
|-------|------|--------|
| RED | `upsert_show_tree_rolls_back_when_episode_insert_fails` | **fail** — `get_show` was `Some` after bad episode FK (`tdd-run.mjs` + direct `cargo test -p media-db`) |
| GREEN | same + all 5 `media-db` integration tests | **pass** |

**Test seam:** invalid episode `season_id` → FK error; assert `Err` and `get_show` is `None`.

## Change

- `crates/media-db/src/catalog.rs`: `pool.begin()` → three `.execute(&mut *tx)` → `tx.commit()`.

## Nested explore

- Implement context: [upsert_show_tree / get_show](9b3b37e3-be0d-48da-8aea-d511d1f90973)

## Commit

- SHA: `964b46e9c6434ed6ad232e888ca15eba7223ea3a`. Not pushed.

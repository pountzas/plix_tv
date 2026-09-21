# Task 2 Fix — Important review finding (SxxExx scan)

**Finding:** `.superpowers/sdd/task-2-review.md` § Important #1 — `parse::<u16>().ok()?` aborted the whole scan on one bad capture.

## Change

- `parse_sxxexx_episode`: `Ok(season)` / `Ok(episode)` with `continue` on parse failure.
- `segment_is_sxxexx_shaped`: drop dotted junk like `S99999E01` from show title when a later valid match wins (needed for `Show.S99999E01.S02E04.mkv` → show `Show`, S2 E4).

## TDD

**RED** (`tdd-run.mjs --expect red`): `status: fail`, `exitCode: 101` — left `Unrecognized`, right `Episode(… S2 E4)`.

**GREEN** (`--expect green`): `status: pass`, `exitCode: 0`.

**Full suite:** `cargo test -p media-core` — 5/5 pass (4 prior + new).

## Commit

- **SHA:** `95e438f93fc0eeb269b13a7826975fe337336830`
- Not pushed.

## Notes

- Task 2 Cycle B “red” was a wrong fixture/expectation, not missing logic (review § Important #2) — history unchanged.
- Task 3 (probe) not started.

## Explore

- Nested explore (composer-2.5-fast): `ea3278a4-bb01-4dfd-91dd-0328ccbe8bed`

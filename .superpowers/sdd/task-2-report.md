# Task 2 Report — Parse TV episode names

**Branch:** `feat/slice-1-windows-desktop`  
**Date:** 2026-09-19  
**Scope:** Task 2 only (SxxExx episodes + unrecognized regression). No probe/db/api.

## Nested agents

| Role | Agent ID |
|------|----------|
| explore (filename + tests + HEAD) | `de8f2c95-bf0a-413c-b8ef-4560aab2d0bb` |

## Base SHA (pre-Task 2)

`b311c4c94a31209029c3e17f5aced140e1c14810`

## Commit SHA (Task 2)

`bcf82b6c380a9e0788d7434a056ab5c2c011dbbc`

## Files changed

- **Modified** `crates/media-core/src/filename.rs` — `parse_sxxexx_episode` (case-insensitive `SxxExx`), tried before movie parsers
- **Modified** `crates/media-core/tests/filename.rs` — `parses_show_season_episode`, `returns_unrecognized_for_random_file`

## TDD evidence

### Cycle A — `parses_show_season_episode`

**RED:**

```powershell
node $env:USERPROFILE\.cursor\skills\test-driven-development\scripts\tdd-run.mjs --cwd "E:\c backup 4 10 25\code\12. win-mac apps\plix_tv" --cmd "cargo test -p media-core parses_show_season_episode -- --nocapture" --expect red
```

```json
{ "ok": true, "status": "fail", "expect": "red", "summary": "Tests failed (assertion)." }
```

**Why expected:** `The.Bear.S02E04.mkv` returned `Unrecognized` before episode parsing.

**GREEN:**

```powershell
node $env:USERPROFILE\.cursor\skills\test-driven-development\scripts\tdd-run.mjs --cwd "E:\c backup 4 10 25\code\12. win-mac apps\plix_tv" --cmd "cargo test -p media-core parses_show_season_episode -- --nocapture" --expect green
```

```json
{ "ok": true, "status": "pass", "expect": "green", "summary": "Tests passed." }
```

### Cycle B — `returns_unrecognized_for_random_file`

**RED:** Assertion failure — expected `Unrecognized` on `The.Bear.S02E04.mkv` (valid episode; wrong expectation for this test name).

```powershell
node $env:USERPROFILE\.cursor\skills\test-driven-development\scripts\tdd-run.mjs --cwd "E:\c backup 4 10 25\code\12. win-mac apps\plix_tv" --cmd "cargo test -p media-core returns_unrecognized_for_random_file -- --nocapture" --expect red
```

```json
{ "ok": true, "status": "fail", "expect": "red", "summary": "Tests failed (assertion)." }
```

**GREEN:** Fixture `vacation_photos_2023.zip` (no movie/episode pattern); no production change required.

```powershell
node $env:USERPROFILE\.cursor\skills\test-driven-development\scripts\tdd-run.mjs --cwd "E:\c backup 4 10 25\code\12. win-mac apps\plix_tv" --cmd "cargo test -p media-core returns_unrecognized_for_random_file -- --nocapture" --expect green
```

```json
{ "ok": true, "status": "pass", "expect": "green", "summary": "Tests passed." }
```

## Full suite

```text
cargo test -p media-core — 4/4 integration tests passed (movie + episode + unrecognized)
```

## Not pushed

Per user policy.

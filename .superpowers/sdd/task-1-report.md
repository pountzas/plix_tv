# Task 1 Report — Parse movie file names

**Branch:** `feat/slice-1-windows-desktop`  
**Date:** 2026-09-19  
**Scope:** Task 1 only (movies). No SxxExx / Task 2.

## Nested agents

| Role | Agent ID |
|------|----------|
| explore (media-core layout) | `972af962-d4cd-41ff-a2c3-fd49c3be971b` |

## Files changed

- **Created** `crates/media-core/src/filename.rs` — locked types + `parse_media_file_name` (dot + paren-year movie paths)
- **Created** `crates/media-core/tests/filename.rs` — integration tests at public seam
- **Modified** `crates/media-core/src/lib.rs` — `pub mod filename;` and re-exports

## TDD evidence

### Cycle A — `parses_movie_title_and_year`

**Step 1:** Test only (`Dune.Part.Two.2024.mkv` → title + year).

**RED (compile — missing exports):**

```powershell
node $env:USERPROFILE\.cursor\skills\test-driven-development\scripts\tdd-run.mjs --cwd "E:\c backup 4 10 25\code\12. win-mac apps\plix_tv" --cmd "cargo test -p media-core parses_movie_title_and_year -- --nocapture" --expect red
```

```json
{
  "ok": false,
  "status": "error",
  "expect": "red",
  "summary": "Run errored (not a clean assertion failure).",
  "firstFailure": "error: could not compile `media-core` (test \"filename\") due to 1 previous error"
}
```

**Why expected:** No `parse_media_file_name` / types yet — compile error before stub.

**RED (runtime — stub `unimplemented!()`):**

Same command after minimal stub in `filename.rs` + `lib.rs` re-exports.

```json
{
  "ok": true,
  "status": "fail",
  "expect": "red",
  "summary": "Tests failed (assertion).",
  "firstFailure": "test parses_movie_title_and_year ... FAILED"
}
```

**Why expected:** Panic from `unimplemented!()` — feature missing, not a typo.

**GREEN:**

```powershell
node $env:USERPROFILE\.cursor\skills\test-driven-development\scripts\tdd-run.mjs --cwd "E:\c backup 4 10 25\code\12. win-mac apps\plix_tv" --cmd "cargo test -p media-core parses_movie_title_and_year -- --nocapture" --expect green
```

```json
{
  "ok": true,
  "status": "pass",
  "expect": "green",
  "summary": "Tests passed."
}
```

### Cycle B — `parses_movie_folder_style_name`

**Step 1:** New test (`Dune Part Two (2024).mkv`).

**RED:**

```powershell
node $env:USERPROFILE\.cursor\skills\test-driven-development\scripts\tdd-run.mjs --cwd "E:\c backup 4 10 25\code\12. win-mac apps\plix_tv" --cmd "cargo test -p media-core parses_movie_folder_style_name -- --nocapture" --expect red
```

```json
{
  "ok": true,
  "status": "fail",
  "expect": "red",
  "summary": "Tests failed (assertion).",
  "firstFailure": "test parses_movie_folder_style_name ... FAILED"
}
```

**Why expected:** Dot-style parser returned `Unrecognized` for paren-year stem.

**GREEN:**

```powershell
node $env:USERPROFILE\.cursor\skills\test-driven-development\scripts\tdd-run.mjs --cwd "E:\c backup 4 10 25\code\12. win-mac apps\plix_tv" --cmd "cargo test -p media-core parses_movie_folder_style_name -- --nocapture" --expect green
```

```json
{
  "ok": true,
  "status": "pass",
  "expect": "green",
  "summary": "Tests passed."
}
```

## Git

**Commit (restored at tip):** `b311c4c94a31209029c3e17f5aced140e1c14810` — `feat(media-core): parse movie file names with TDD`  
**Earlier history commit:** `a7be92d54299e1aa97f249b53ad5669ba0e1c94d` — `parse movie file names via TDD (dots + folder-style year)` (tree later dropped by Task 0 scaffold `8d13370`; sources re-committed as `b311c4c`)  
**Files:** `crates/media-core/src/filename.rs`, `crates/media-core/tests/filename.rs`, `crates/media-core/src/lib.rs`  
**Not pushed.**

## Result

**DONE** — 2/2 integration tests pass; committed `b311c4c94a31209029c3e17f5aced140e1c14810`.

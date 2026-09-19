# Task 9 Report — Playback session (direct play)

**Date:** 2026-09-19  
**Status:** DONE  
**Nested explore:** `3e1b56d1-b721-4392-9b3b-3ec04688fe09`

## Scope

- `media_core::decide_direct_play` → `PlaybackPlan` (`DirectPlay` | `Unavailable`)
- `POST /api/playback/session` JSON: request `{ mediaId, mediaKind }`, response `{ mode, url, reason }`
- Stream URL shape `/stream/{id}` (oneshot; no bind — `main` still empty)

No desktop UI (Tasks 10–12). Did not touch Task 8 RAM buffering.

## TDD cycles

### `decide_direct_play_when_file_exists`

| Phase | Result |
|-------|--------|
| RED | `tdd-run --expect red` → `status: fail` (stub Unavailable) |
| GREEN | `tdd-run --expect green` → `status: pass` |

### `decide_unavailable_when_missing`

| Phase | Result |
|-------|--------|
| RED | `tdd-run --expect red` → `status: fail` (wrong reason) |
| GREEN | `tdd-run --expect green` → `status: pass` (`reason: file_not_found`) |

### `playback_session_direct_play`

| Phase | Result |
|-------|--------|
| RED | `tdd-run --expect red` → `status: fail` (404 vs 200) |
| GREEN | `tdd-run --expect green` → `status: pass` (`mode: direct_play`, `url: /stream/abc`) |

## Verification

- `cargo test -p media-core` — playback 2/2 + prior green
- `cargo test -p media-server` — api 3 + stream 1 + playback 1
- `cargo test --workspace` — all crates green

## Commit

SHA: `cb13c9253f87ff9828ece92baa0989210be439b3` (not pushed).

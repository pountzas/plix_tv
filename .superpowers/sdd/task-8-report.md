# Task 8 Report — HTTP Range stream

**Date:** 2026-09-19  
**Status:** DONE  
**Nested explore:** `5f9f6d78-35df-4ce9-884e-6ef049127ed9`

## Scope

`GET /stream/{id}` looks up `media_files.path` by id and serves file bytes with HTTP Range:

- **206** Partial Content + `Content-Range` when `Range` present
- **200** full body when no `Range`
- **416** when range unsatisfiable

No playback session (Task 9). No scan→`media_files` writer (test inserts row manually).

## TDD cycle

### `stream_range_first_five_bytes`

| Phase | Result |
|-------|--------|
| RED | `tdd-run --expect red` → `status: fail` (404 vs 206) |
| GREEN | `tdd-run --expect green` → `status: pass` |

Fixture `tests/fixtures/tiny.bin` = `abcdefghijklmnopqrstuvwxyz` (26 bytes). Request `Range: bytes=0-4` → `Content-Range: bytes 0-4/26`, body `abcde`.

## Verification

- `cargo test -p media-server` — api 3/3 + stream 1/1
- `cargo test --workspace` — all crates green

## Notes

- Axum 0.8 path param: `/stream/{id}` (oneshot; no bind).
- Test inserts `libraries` + `media_files` via SQL pointing at fixture.

## Commit

SHA: `375ecd8de7d96d4500bc47eaf18bcb1d700b5005` (not pushed).

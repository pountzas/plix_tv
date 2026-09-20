# Task 8 Review — HTTP Range stream (`GET /stream/:id`)

**Date:** 2026-09-19  
**Base:** `0992889291bdc2761fa93bc653890b93c330179a` (Task 7 tip)  
**Head:** `375ecd8de7d96d4500bc47eaf18bcb1d700b5005`  
**Plan:** `docs/plans/2026-09-19-slice-1-windows-desktop.md` § Task 8  
**Gate:** `.superpowers/sdd/verify-gate-task-8.log` → **GATE PASSED**  
**Claims:** `.superpowers/sdd/task-8-report.md` (unverified; cross-checked against diff + gate)  
**Diff:** `.superpowers/sdd/review-package-task-8.diff` (media-server only)  
**Nested explore:** `060d2d6c-64c6-4d7c-ae15-e6316a2bf4ad` — named risk: sync full-slice/`read_to_end` buffering in async handler

---

### Spec Compliance ✅ (+ ⚠️ claim-only TDD)

| Requirement | Verdict |
|-------------|---------|
| Files: `routes/stream.rs`, `tests/stream.rs`, fixture `tiny.bin` = `abcdefghijklmnopqrstuvwxyz` | ✅ |
| `GET /stream/:id` looks up `media_files.path` by id | ✅ Axum 0.8 route `/stream/{id}` + SQL `SELECT path … WHERE id = ?` |
| Step 1 test: id `file1`, `Range: bytes=0-4` → **206**, `Content-Range: bytes 0-4/26`, body `abcde` | ✅ `stream_range_first_five_bytes` |
| Step 3: implement **206** / **200** full / **416** | ✅ branches in `stream_media_inner` + `parse_bytes_range` |
| Oneshoot / no bind; `127.0.0.1` if bind | ✅ `tower::ServiceExt::oneshot` (bind N/A) |
| Manual `media_files` insert in tests OK | ✅ SQL insert after `insert_library` |
| No Task 9 playback session | ✅ no `playback` route/module in this diff |
| TDD red→green | ⚠️ report claims `tdd-run` only; gate proves green suite |

Functional + structural Task 8 items are met. Scope correctly excludes playback session and scan→`media_files` writer.

---

### Strengths

- Tight, plan-shaped surface: route wired in `app.rs`, handler isolated in `routes/stream.rs`, integration test + exact-byte fixture match Step 1.
- Real SQLite path lookup + real file bytes via oneshot — not mocked Range math.
- Range parser covers inclusive `start-end`, open-ended `start-`, and suffix `-N`, with 416 for unsatisfiable cases; sets `Accept-Ranges: bytes` on 206.
- Diff stays in `media-server` only; desktop/Tauri untouched (gate skip justified).

---

### Issues

#### Critical (Must Fix)

_None._

#### Important (Should Fix)

_None for Task 8 acceptance._ (Forward risk below is tracked as Minor / pre–Task 11.)

#### Minor (Nice to Have)

1. **Full response body buffered in RAM (incl. open-ended Range)**  
   - File: `crates/media-server/src/routes/stream.rs:52-70`, `:122-128`  
   - Explore (`060d2d6c-64c6-4d7c-ae15-e6316a2bf4ad`): **Acceptable-for-now** for Task 8 (26-byte fixture / single mandated 206 test).  
   - Why: `read_to_end` (200) and `read_exact` for `bytes=start-` (end = `file_len - 1`) load the whole (remainder) file into a `Vec` on the async runtime — will hurt real movie playback later.  
   - Fix (before Task 11 / real mpv): stream via `Body` + `spawn_blocking` / async file reader; do not buffer entire media.

2. **200 and 416 paths untested**  
   - File: `crates/media-server/tests/stream.rs` (only `stream_range_first_five_bytes`)  
   - Why: Plan Step 1 only requires the 206 case; Step 3’s 200/416 are implement-only. Regressions in full-body or unsatisfiable ranges would be silent.  
   - Fix: Optional oneshot cases — no `Range` → 200 + full body; `bytes=100-` on 26-byte file → 416.

3. **416 responses lack `Content-Range: bytes */size`**  
   - File: `stream.rs:19` (`Err(status).into_response()`) + `parse_bytes_range` error paths  
   - Why: RFC 7233 expects absolute length on 416; clients may rely on it.  
   - Fix: Build a 416 response with `Content-Range: bytes */{file_len}` when length is known.

4. **`std::mem::forget(tempdir)` in stream test harness**  
   - File: `crates/media-server/tests/stream.rs:11-13`  
   - Why: Same intentional leak as Task 7 `api.rs` / media-db tests; process-lifetime only.  
   - Fix (optional): return `(AppState, TempDir)` and hold the guard in the test.

5. **TDD RED evidence not in review package**  
   - Report tables claim `tdd-run --expect red/green`; gate only proves green.  
   - Fix: Attach/redact `tdd-run` logs when policy requires independent red-first proof.

---

### Recommendations

- Proceed to Task 9 (playback session); keep `app(state)` oneshot seam.
- Before Task 11 real-media play: replace in-memory full/open-ended Range reads with streaming I/O off the async worker threads.
- Optional: add 200 + 416 oneshot tests while the fixture is still tiny.

---

**Verification gate:** GATE PASSED (`cargo test --workspace`; media-server api 3/3 + stream 1/1; desktop `tsc`+vitest; `tauri dev` SKIP OK — apps/desktop unchanged vs BASE).

**Task quality:** Approved

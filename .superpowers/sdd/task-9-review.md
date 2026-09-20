# Task 9 Review — Playback session (direct play)

**Date:** 2026-09-19  
**Base:** `375ecd8de7d96d4500bc47eaf18bcb1d700b5005` (Task 8 tip)  
**Head:** `cb13c9253f87ff9828ece92baa0989210be439b3`  
**Plan:** `docs/plans/2026-09-19-slice-1-windows-desktop.md` § Task 9 + locked `decide_direct_play` / `PlaybackPlan`  
**Gate:** `.superpowers/sdd/verify-gate-task-9.log` → **GATE PASSED**  
**Claims:** `.superpowers/sdd/task-9-report.md` (unverified; cross-checked against diff + gate)  
**Diff:** `.superpowers/sdd/review-package-task-9.diff` (media-core + media-server + SDD docs)  
**Nested explore:** [`b3c4e086-0a3c-42a5-a9eb-1e30b8307bc5`](b3c4e086-0a3c-42a5-a9eb-1e30b8307bc5) — named risk: blocking `Path::is_file` in async session handler  

Judged **code in the review package** (detached HEAD / branch reattach ignored).

---

### Spec Compliance ✅ (+ ⚠️ claim-only TDD)

| Requirement | Verdict |
|-------------|---------|
| Locked `PlaybackMode` / `PlaybackPlan` / `decide_direct_play(file_exists, media_id)` | ✅ `crates/media-core/src/playback.rs` matches plan types |
| DirectPlay → `url_path` `/stream/{id}`; Unavailable → `reason: file_not_found` | ✅ |
| Tests: `decide_direct_play_when_file_exists`, `decide_unavailable_when_missing` | ✅ `media-core/tests/playback.rs` |
| `POST /api/playback/session` JSON request `{ mediaId, mediaKind }` | ✅ camelCase + `MediaKindDto` movie\|episode |
| Response `{ mode, url, reason }` with `direct_play` + `/stream/abc` | ✅ serde snake_case mode + HTTP test asserts |
| Session yields stream URL path (oneshot; no bind) | ✅ `playback_session_direct_play` via `ServiceExt::oneshot` |
| `mediaKind` may be unused in Slice 1 | ✅ `let _kind = body.media_kind` |
| No desktop UI (Tasks 10–12) | ✅ apps/desktop unchanged in package; gate Tauri skip OK |
| TDD red→green | ⚠️ report claims `tdd-run` only; gate proves green suite |

Functional + structural Task 9 items are met. Scope correctly excludes desktop client/UI and OpenAPI (Task 12).

---

### Strengths

- Plan-shaped core: pure `decide_direct_play` in media-core; HTTP adapter maps `url_path` → JSON `url` without inventing a second decision API.
- Real integration path: SQLite `media_files` lookup + fixture file existence + oneshot POST — not a mocked router stub.
- Locked JSON field names and mode strings match Slice 1 contract (`direct_play` / `unavailable`, null `reason` on success).
- Diff stays in media-core + media-server (+ SDD docs); desktop/Tauri untouched (gate skip justified).

---

### Issues

#### Critical (Must Fix)

_None._

#### Important (Should Fix)

_None for Task 9 acceptance._

#### Minor (Nice to Have)

1. **Blocking `Path::is_file` on async runtime**  
   - File: `crates/media-server/src/routes/playback.rs:79` (`resolve_playback_plan`)  
   - Explore (`b3c4e086-0a3c-42a5-a9eb-1e30b8307bc5`): **Acceptable-for-now** for Slice 1 / Task 9 (single cheap local stat). Same class as Task 8 stream sync I/O.  
   - Why: Can stall the Tokio worker under concurrent play later.  
   - Fix (before heavy Task 11 load if needed): `spawn_blocking` / async metadata.

2. **No HTTP coverage for Unavailable**  
   - File: `crates/media-server/tests/playback.rs` (only `playback_session_direct_play`)  
   - Why: Plan Step 5 only mandates the DirectPlay JSON case; missing-id / missing-file → `mode: unavailable` / `reason: file_not_found` is unit-tested in media-core only.  
   - Fix: Optional oneshot with unknown `mediaId` asserting unavailable JSON + 200.

3. **`progress.md` / report still placeholder SHA in package**  
   - Review package still has `TASK9_SHA_PLACEHOLDER` / “filled after commit”; gate HEAD is `cb13c92`.  
   - Fix: Fill SHA in progress/report on next docs touch (non-blocking).

4. **TDD RED evidence not in review package**  
   - Report tables claim `tdd-run --expect red/green`; gate only proves green.  
   - Fix: Attach/redact `tdd-run` logs when policy requires independent red-first proof.

5. **`std::mem::forget(tempdir)` in playback test harness**  
   - File: `crates/media-server/tests/playback.rs` (same pattern as stream/api tests)  
   - Why: Intentional process-lifetime leak; fine for oneshot tests.  
   - Fix (optional): return `(AppState, TempDir)` and hold the guard.

---

### Recommendations

- Proceed to Task 10 (desktop API client); keep session JSON contract as-is.
- Optional: oneshot Unavailable session test while the fixture harness is fresh.
- Before Task 11 real-media stress: revisit blocking FS in playback + stream handlers together.

---

**Verification gate:** GATE PASSED (`cargo test --workspace`; media-core playback 2/2; media-server playback 1/1 + api/stream prior; desktop `tsc`+vitest; `tauri dev` SKIP OK — apps/desktop unchanged vs BASE). Detached HEAD noted in gate — not used against the verdict.

**Task quality:** Approved

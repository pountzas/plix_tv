# Task 7 Review — Axum health + libraries + catalog

**Date:** 2026-09-19  
**Base:** `107cf4804bc2d09e4580112a16ec3160505fa4e1`  
**Head:** `0992889291bdc2761fa93bc653890b93c330179a` (feature `b71c14d`)  
**Plan:** `docs/plans/2026-09-19-slice-1-windows-desktop.md` § Task 7  
**Gate:** `.superpowers/sdd/verify-gate-task-7.log` → **GATE PASSED**  
**Claims:** `.superpowers/sdd/task-7-report.md` (unverified; cross-checked against diff + gate)

---

### Spec Compliance ✅ (+ ⚠️ claim-only TDD)

| Requirement | Verdict |
|-------------|---------|
| `pub fn app(state: AppState) -> Router` for oneshot | ✅ `app.rs` |
| `GET /health` → 200 `{"status":"ok"}` | ✅ route + `health_ok` |
| `POST`/`GET /api/libraries` with `kind: "movies"` | ✅ handlers + `create_then_list_libraries_movies_kind` |
| `GET /api/movies` after insert | ✅ `list_movies` + `list_movies_after_insert` |
| `tower::ServiceExt::oneshot` (multi-call via `into_service` + `ready`/`call`) | ✅ |
| No `/stream` | ✅ out of scope (Task 8) |
| DTOs from plan (`LibraryDto`, `MovieDto` + `libraryId` camelCase) | ✅ |
| Bind `127.0.0.1` if bind | ✅ N/A — plan: bind not required |
| `anyhow` in media-server only | ✅ dep present; unused until `main` wires |
| TDD red→green | ⚠️ report claims only; no `tdd-run` artifacts in package |

Functional + structural plan items are met. Scope correctly excludes stream/playback/`media_files` writer.

---

### Strengths

- Clean Router factory + `AppState { pool }` seam matches the locked file tree (`app.rs`, `state.rs`, `routes/{health,libraries,catalog}.rs`, `tests/api.rs`).
- Integration tests hit real SQLite (migrate + insert/upsert), not mocked handlers; assertions cover status, JSON shape, and `libraryId` camelCase.
- DTO mapping aligns with locked JSON contract (`kind: "movies"|"tv"`, `MovieDto.libraryId`).
- Axum 0.8.9 + `with_state` / oneshot usage is current and appropriate; no premature stream/playback surface.

---

### Issues

#### Critical (Must Fix)

_None._

#### Important (Should Fix)

_None._

#### Minor (Nice to Have)

1. **Unused `anyhow` dependency**  
   - File: `crates/media-server/Cargo.toml` (`anyhow = "1.0.104"`); `main.rs` still empty.  
   - Why: Dead dep until binary bind/error context; allowed by global constraint but unused this task.  
   - Fix: Wire in `main` later, or leave until Task that binds the server.

2. **No `media-db` unit test for `list_movies`**  
   - File: `crates/media-db/src/catalog.rs` (+ `tests/repos.rs` unchanged).  
   - Why: Covered only via HTTP oneshot; DB-layer regression would need the server test.  
   - Fix: Optional `list_movies_after_upsert` in `repos.rs` (not required by Task 7 text).

3. **`test_state` uses `std::mem::forget(tempdir)`**  
   - File: `crates/media-server/tests/api.rs:11-14`  
   - Explore (`601d5144-666f-4fd5-9066-128bb7b9d048`): **Acceptable** — same pattern as `media-db`/`media-core` tests; prevents dropping DB path while pool is live. Hygiene leak until process exit only.  
   - Fix (optional): return `(AppState, TempDir)` and hold the guard in each test.

4. **TDD RED evidence not in review package**  
   - Report tables claim `tdd-run --expect red/green`; gate only proves green suite.  
   - Why: Cannot independently confirm iron-law red-first from artifacts here.  
   - Fix: Attach/redact `tdd-run` logs next time if gate policy requires it.

---

### Recommendations

- Proceed to Task 8 (Range `/stream`); keep `app(state)` as the oneshot seam.
- When implementing `main`, bind `127.0.0.1` only and use the reserved `anyhow`.
- Task 6 follow-up (`media_files` writer) remains deferred — correctly out of Task 7.

---

**Verification gate:** GATE PASSED (`cargo test --workspace`, `media-server` api 3/3, desktop `tsc`+vitest; `tauri dev` SKIP OK — desktop unchanged vs BASE).

**Task quality:** Approved

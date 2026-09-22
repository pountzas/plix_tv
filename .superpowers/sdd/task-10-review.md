# Task 10 Review — Desktop API client (Vitest)

**Date:** 2026-09-19  
**Base:** `24e76d66f4eb4c96c24db269660effb99d58c573` (Task 9 tip)  
**Head:** `b1d57d8e49bd4bddbedd34481127c52e8c502120`  
**Plan:** `docs/plans/2026-09-19-slice-1-windows-desktop.md` § Task 10 + locked JSON (`types.ts` block ~L152–160)  
**Gate:** `.superpowers/sdd/verify-gate-task-10.log` → **GATE PASSED**  
**Claims:** `.superpowers/sdd/task-10-report.md` (unverified; cross-checked against diff + gate + local `tsc`/`vitest`)  
**Diff:** `.superpowers/sdd/review-package-task-10.diff` (3 new files under `apps/desktop/src/api/` only)  
**Nested explore:** none — no named forward risk warranting explore (unlike Task 9 blocking FS / Task 8 Range RAM)

Judged **code in the review package** (no `git checkout`).

---

### Spec Compliance ✅ (+ ⚠️ claim-only TDD)

| Requirement | Verdict |
|-------------|---------|
| Files: `types.ts`, `client.ts`, `client.test.ts` | ✅ |
| `LibraryKindDto`, `LibraryDto`, `createClient(baseUrl)`, `PlixClient` shape | ✅ matches plan § Task 10 |
| `MovieDto` `{ id, title, year, libraryId }` | ✅ aligned to plan + server `catalog.rs` camelCase JSON |
| `PlaybackSessionRequest` / `PlaybackSessionResponse` | ✅ `mediaId`/`mediaKind`; modes `direct_play` \| `unavailable`; nullable `url`/`reason` |
| `listLibraries` → `GET` `/api/libraries` | ✅ `client.ts` + server `app.rs` |
| `createLibrary` → `POST` `/api/libraries` + JSON body | ✅ |
| `listMovies` → `GET` `/api/movies` | ✅ |
| `createPlaybackSession` → `POST` `/api/playback/session` | ✅ preserves Task 9 session contract |
| Non-OK `fetch` throws | ✅ implemented (not plan-mandatory) |
| Step 1: mock fetch, assert `listLibraries()[0].name === "Films"` | ✅ |
| Step 5: session `mode === "direct_play"`, `url === "/stream/abc"` | ✅ |
| Vitest mocks global `fetch` only; no browse UI / player | ✅ diff scope; no Task 11/12 files |
| No `React.FC`; no barrel `index.ts` under `api/` | ✅ |
| TDD red→green (`tdd-run`) | ⚠️ report tables only; gate + local run prove green (5/5 tests) |

Functional + structural Task 10 items are met. Scope is correctly limited to the typed client; `src-tauri` unchanged (Tauri dev skip OK).

---

### Strengths

- Plan-shaped surface: DTOs live in `types.ts`; `PlixClient` interface co-located; `createClient` is a thin fetch adapter with shared `joinUrl` trailing-slash handling.
- Server route parity: all four methods target the same paths wired in `crates/media-server/src/app.rs` (libraries, movies, playback session).
- Session JSON uses camelCase request fields via `JSON.stringify(input)` on `PlaybackSessionRequest` — matches Task 9 HTTP contract without re-encoding field names.
- Four happy-path tests cover every `PlixClient` method (report’s extra `createLibrary` / `listMovies` cycles are appropriate given the locked interface, even though plan steps 1/5 only spell out libraries + session explicitly).
- Diff is minimal (96 + 62 + 43 lines); no sidecar, React views, or OpenAPI (Tasks 11–12).

---

### Issues

#### Critical (Must Fix)

_None._

#### Important (Should Fix)

_None for Task 10 acceptance._ (Fetch-call assertions are recommended before Task 11 wiring; tracked under Minor.)

#### Minor (Nice to Have)

1. **Fetch “seam” tests assert responses only, not outbound calls**  
   - File: `apps/desktop/src/api/client.test.ts`  
   - Why: Stubs replace `fetch` but never `expect(fetch).toHaveBeenCalledWith(...)` for URL (`http://127.0.0.1:32400/api/...`), `method`, or POST bodies (`createLibrary`, `createPlaybackSession`). Wrong paths or missing `content-type` would still pass.  
   - Fix: Capture `vi.mocked(fetch)` and assert call shape per method (especially POST JSON).

2. **No test for non-OK `fetch` error paths**  
   - File: `apps/desktop/src/api/client.ts` (throw branches) / `client.test.ts`  
   - Why: Error messages with status codes are implemented but untested; regressions would go unnoticed.  
   - Fix: One test per method (or one parameterized case) with `{ ok: false, status: 500 }`.

3. **Inline `createLibrary` input type duplicated**  
   - Files: `types.ts` (`PlixClient.createLibrary` input) and `client.ts` (same inline object type)  
   - Why: Plan uses inline shape (spec OK); a named `CreateLibraryInput` would dedupe and match “named types” preference without changing public API.  
   - Fix: Optional type alias in `types.ts` reused in `PlixClient` + `createClient` implementation.

4. **TDD RED evidence not in review package**  
   - Report claims four `tdd-run --expect red/green` cycles; gate/review only prove green.  
   - Fix: Attach/redact `tdd-run` logs when policy requires independent red-first proof (same class as Tasks 8–9).

5. **Runtime typing is assert-only (`as LibraryDto[]`)**  
   - File: `client.ts`  
   - Why: Acceptable for Slice 1 client; no zod/validation. Document or defer until OpenAPI client generation (Task 12).  
   - Fix: None required for Task 10.

---

### Recommendations

- Proceed to Task 11 (sidecar + FakePlayer + Play UI) using `createClient('http://127.0.0.1:32400')` (or sidecar base URL from config).
- Before UI integration: strengthen fetch seam tests with URL/method/body assertions (quick win).
- Keep session DTOs unchanged per Task 9 review.

---

**Verification gate:** GATE PASSED (`cargo test --workspace`; `cargo check` desktop `src-tauri`; `apps/desktop` `npx tsc -b` + `npm test` — 2 files, 5 tests; **independently re-run 2026-09-19** with same result). `npm run tauri dev` **SKIPPED** — `src-tauri` unchanged vs BASE `24e76d66` (appropriate).

**Task quality:** Approved

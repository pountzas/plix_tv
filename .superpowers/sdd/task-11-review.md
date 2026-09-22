# Task 11 Review — Desktop browse + play UI

**Date:** 2026-09-19  
**Base:** `b1d57d8e49bd4bddbedd34481127c52e8c502120` (Task 10 tip)  
**Head:** `5910864692f1e1a5a3d08bdee32566ef9308ad29`  
**Branch:** `feat/slice-1-windows-desktop` (not detached)  
**Plan:** `docs/plans/2026-09-19-slice-1-windows-desktop.md` § Task 11 Step 5 (browse/play UI) under locked tree: UI lists movies, add library, play callback with stream URL — Task 12 owns mpv / FakePlayer / sidecar / OpenAPI / mobile stubs  
**Gate:** `.superpowers/sdd/verify-gate-task-11.log` → **GATE PASSED**  
**Claims:** `.superpowers/sdd/task-11-report.md` (unverified RED logs; cross-checked against diff + gate + source)  
**Diff:** `.superpowers/sdd/review-package-task-11.diff` (6 files under `apps/desktop/src/` only; `src-tauri` unchanged)  
**Nested explore:** [`33f5e246-8c30-436c-8ddd-ada2e05f8fe0`](33f5e246-8c30-436c-8ddd-ada2e05f8fe0) (composer-2.5-fast)

Judged **code in the review package** (no `git checkout`).

---

### Scope check ✅

| Path | Role |
|------|------|
| `App.tsx` / `App.css` | Browse libraries + movies grid + Play + chrome text |
| `App.test.tsx` | Three UI acceptance tests |
| `config/mediaServer.ts` | `MEDIA_SERVER_BASE_URL` |
| `stores/playerChromeStore.ts` | Zustand stream URL chrome only |
| `main.tsx` | `QueryClientProvider` + `<App />` |

**Task 12 leakage:** **None.** No mpv, Rust `FakePlayer` / `MediaPlayer`, sidecar spawn/`externalBin`, OpenAPI, or mobile stubs. Test helper `createFakeClient` is a Vitest `PlixClient` mock, not the Rust player. Player section is placeholder chrome (`Playing: {url}`), not embed/IPC.

Original plan file list still names `sidecar.rs` / `player.rs`; locked tree correctly deferred those to Task 12. This commit matches the locked UI slice only.

---

### Spec Compliance ✅ (+ ⚠️ claim-only TDD)

| Requirement | Verdict |
|-------------|---------|
| Lists movies | ✅ `listMovies` → grid shows title (test: `Heat`) |
| Adds a library | ✅ Name/Path/Kind form → `createLibrary` → list shows name + path |
| Play invokes callback with stream URL | ✅ session `direct_play` `/stream/abc` → `onPlay('http://127.0.0.1:32400/stream/abc')` |
| Query for lists; Zustand for player chrome | ✅ TanStack Query + `playerChromeStore` |
| Injected `PlixClient` in tests | ✅ `AppProps.client` |
| Absolute stream URL join | ✅ `resolvePlayableUrl` + `joinStreamUrl` |
| TDD red→green (fail not compile) | ⚠️ report tables claim `tdd-run --expect red` → `status: fail` then green; gate proves green only (3 App UI + 4 client + 1 placeholder = 8) |

Functional Task 11 (locked) items are met. `src-tauri` unchanged → Tauri dev skip OK.

---

### Quality ✅

| Check | Result |
|-------|--------|
| React 19.x (package `^19.2.8`) | ✅ named `export function App`; no `React.FC` |
| Named types | ✅ `AppProps`, `PlayerChromeState`; DTO imports from `api/types` |
| No barrel `index.ts` | ✅ direct imports |
| Exhaustive `switch` + `never` | ✅ `resolvePlayableUrl` on `PlaybackModeDto` |
| thiserror / anyhow | N/A (no Rust in diff) |
| Ledger follow-ups (media_files, Range RAM, unused anyhow, tempdir, blocking `Path::is_file`) | Unchanged — Task 11 did not touch server/scan; not re-opened |

---

### Strengths

- Clean DI seam: optional `client` / `onPlay` / `baseUrl` keeps RTL tests off the network and leaves production entry free of a player wire-up until Task 12.
- Session mode handling is exhaustive and refuses `unavailable` / missing `url` without calling `onPlay`.
- Invalidate-on-create for libraries matches Query-first plan Step 5 without over-scoping into scan UI.
- Diff is UI-only; no premature sidecar or OpenAPI work.

---

### Issues

#### Critical (Must Fix)

_None._

#### Important (Should Fix)

_None for Task 11 acceptance._

#### Minor (Nice to Have)

1. **TDD RED evidence not in review package**  
   - Report claims three `tdd-run --expect red/green` cycles; gate/review only prove green.  
   - Fix: Attach/redact `tdd-run` logs when policy requires independent red-first proof (same class as Tasks 8–10).

2. **Default `createClient(baseUrl)` recreated every render**  
   - File: `App.tsx` (`client ?? createClient(baseUrl)`)  
   - Why: Harmless with stable `queryKey`s; slightly noisy object churn.  
   - Fix: `useState`/`useMemo` once, or always inject from `main.tsx`.

3. **No UI coverage for `unavailable` / null URL**  
   - File: `App.test.tsx`  
   - Why: `resolvePlayableUrl` branches exist but only happy-path play is tested.  
   - Fix: One test that asserts `onPlay` not called and chrome shows “No stream selected”.

4. **Production `main.tsx` does not pass `onPlay`**  
   - Expected for this locked UI slice; chrome still updates via Zustand.  
   - Fix: Wire Task 12 FakePlayer/mpv load callback (out of scope here).

5. **Play test does not assert `createPlaybackSession` args**  
   - Why: Callback URL is asserted; wrong `mediaId`/`mediaKind` would still pass if mock ignores input.  
   - Fix: `expect(createPlaybackSession).toHaveBeenCalledWith({ mediaId: 'movie-heat', mediaKind: 'movie' })`.

#### Nit

1. Dual `export function App` + `export default App` (scaffold leftover). Prefer one export style.

---

### Recommendations

- Proceed to Task 12 (FakePlayer / mpv IPC, sidecar + `/health`, OpenAPI, mobile stubs) — wire `onPlay` (or equivalent) from chrome/store into the player.
- Do not block on prior ledger items unless Task 12 real play hits `media_files` / Range RAM limits.

---

**Verification gate:** GATE PASSED (`cargo test --workspace`; `cargo check` desktop `src-tauri`; `apps/desktop` `npx tsc -b` + `npm test` — 3 files, 8 tests; `npm run tauri dev` **SKIPPED** — `src-tauri` unchanged vs BASE).

**Verdict:** **Approved**

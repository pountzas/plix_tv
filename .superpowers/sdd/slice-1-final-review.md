# Slice 1 Final Review — Windows desktop (whole branch)

**Date:** 2026-09-20  
**Branch:** `feat/slice-1-windows-desktop` (name unchanged)  
**HEAD:** `51d2ef80afe074b38f821c8bc11c16f7b6224301`  
**Base / merge-base with `dev`:** `a3442757f1626a1b1336cc15936170fb61f386c6`  
**Plans:** `docs/plans/README.md`, `docs/plans/2026-09-19-slice-1-windows-desktop.md`  
**Product intent:** Windows `media-server.exe` (Axum + SQLite) as Tauri 2 sidecar; React/Vite UI; mpv plays `GET /stream/:id` Range on **127.0.0.1 only**.

**Nested explore (leaf, no recurse):**
- Tree vs locked paths: [`f35118a4-aae9-4949-a7cf-88a1e3d4ab1b`](f35118a4-aae9-4949-a7cf-88a1e3d4ab1b) (composer-2.5-fast)
- API / Range stream vs OpenAPI: [`44fff0cf-f5ad-4d96-95ff-c00969cb18be`](44fff0cf-f5ad-4d96-95ff-c00969cb18be) (composer-2.5-fast)

Judged **the slice as shipped on HEAD**, not per-task Approvals. No product-code edits. No commit / push / history rewrite.

---

## Verdict

**Changes requested**

Five Important findings. Per-task reviews for Tasks 0–12 (including Task 5 fix) are **Approved** and remain valid as *task* gates. They do **not** make Slice 1 shippable: README ships “Sidecar, scan movies/TV, mpv via `/stream`”, and the locked tree still names `sidecar.rs` / `player.rs`.

**Shippable without FakePlayer / sidecar?** **No.** Those files are on the locked tree and in README/goal acceptance. Waiving them still leaves an empty `media-server` `main`, no scan trigger, and no `media_files` rows for Play/`/stream`.

---

## Coverage vs plan Tasks 0–12

| Task | Plan intent | HEAD | Per-task review | Slice note |
|------|-------------|------|-----------------|------------|
| 0 | Cargo/Tauri/Vite workspace, `externalBin` stub | Present | Approved | `fn main() {}` left as placeholder; never replaced |
| 1 | Movie filename parse | Present; locked types match | Approved | Dots + `(year)` |
| 2 | SxxExx parse + Unrecognized | Present; SxxExx before year | Approved (+ fix) | Invalid u16 `continue` |
| 3 | `Probe` + ffprobe JSON + `FakeProbe` | Present | Approved | Codec type/name only (plan Step 3) |
| 4 | `LibraryRecord` + `001_init.sql` | Present | Approved | Full table set including `media_files` |
| 5 | Catalog + progress repos | Present | Needs fixes → **fix Approved** | `upsert_show_tree` in one tx |
| 6 | `scan_library` Heat + Bear | Present | Approved | **plan-vs-cycle** `Catalog` + `ScanLibrary`; **no `media_files` writer** |
| 7 | Health / libraries / movies | Present; oneshot `app()` | Approved | No scan HTTP; bind deferred |
| 8 | Range `GET /stream/:id` | Present; 206 test on `tiny.bin` | Approved | RAM-buffers body; test-only `media_files` insert |
| 9 | `PlaybackPlan` + session POST | Present | Approved | Lookup `media_files`; `mediaKind` ignored; blocking `is_file` |
| 10 | Desktop `createClient` | Present | Approved | DTOs match locked JSON names |
| 11 | Sidecar + FakePlayer + Play UI | **UI only** | Approved (UI slice) | **`sidecar.rs` / `player.rs` missing**; no scan button; `onPlay` optional stub |
| 12 | OpenAPI + mobile/TV README stubs | Present | Approved | Did **not** own FakePlayer/sidecar; documented as ledger only |

Locked tree extras (OK): `media-server` `lib.rs` / `routes/mod.rs`, extra playback tests, `openapi.contract.test.mjs`, desktop `App.tsx` / store / `mediaServer.ts`.

Locked tree **missing:** `apps/desktop/src-tauri/src/sidecar.rs`, `apps/desktop/src-tauri/src/player.rs` (`MediaPlayer` / `FakePlayer` / `MpvPlayer`). Sidecar **config only** (`externalBin`, shell capabilities). No `media-server-<triple>.exe` in `binaries/` (gitignored stub). No `mpv.exe` / `ffprobe.exe` in `third_party/` (documented drop zone).

---

## Spec sampling (locked types vs code)

| Contract | Status |
|----------|--------|
| `LibraryKind` / `ParsedMovie` / `ParsedEpisode` / `ParsedMediaName` / `parse_media_file_name` | Match plan |
| `Probe` / `ProbeResult` / stream structs / `probe_result_from_ffprobe_json` | Match; width/height/language/container unused (plan: codec fields only) |
| `LibraryRecord` + insert/list | Match |
| `upsert_movie` / `get_movie` / `upsert_show_tree` / `put_progress` / `get_progress` | Match |
| `scan_library` | Behavior match; **signature drift** (`&C: Catalog`, `ScanLibrary`) documented Task 6 |
| `PlaybackMode` / `PlaybackPlan` / `decide_direct_play` | Match (`/stream/{id}`, `file_not_found`) |
| JSON DTOs (`LibraryDto`, `MovieDto`, session request/response) | Match camelCase + `direct_play` / `unavailable` in OpenAPI, `types.ts`, Axum serde |
| `ShowDto` / `SeasonDto` / `EpisodeDto` | **Absent** from OpenAPI and desktop `types.ts` (no TV HTTP yet) |
| Range stream 206 / 200 / 416 | Implemented; 206 tested; 200/416 untested |
| Bind `127.0.0.1` only | **Doc + desktop config only** — no `TcpListener` |
| Desktop client 4 methods | Match Task 10 |
| Browse/play UI | Add library + movies grid + Play URL chrome; **no scan**; **no mpv** |

---

## Spec gaps (Play / mpv / sidecar, scan→`media_files`, Range)

### Play / mpv / sidecar

Plan Task 11 files + interfaces (`MediaPlayer`, `FakePlayer` load of `http://127.0.0.1:32400/stream/abc`, production `MpvPlayer` IPC, sidecar spawn, poll `GET /health`) are **not on HEAD**. Task 11 review deferred them to Task 12; Task 12 verbatim scope is OpenAPI + README stubs only. **Slice closeout does not inherit that deferral.**

Desktop Play (`App.tsx`) POSTs a session, joins `http://127.0.0.1:32400` + `/stream/...`, writes Zustand chrome, optionally calls `onPlay`. `main.tsx` does not pass `onPlay`. Player section is text: `Playing: {url}`.

`crates/media-server/src/main.rs` is still `fn main() {}`. Even a manual `media-server.exe` does not listen. Tauri `lib.rs` does not spawn the sidecar.

### scan → `media_files`

Schema has `media_files` (`001_init.sql`). Stream and playback session `SELECT path FROM media_files WHERE id = ?`. Scan upserts movies / show tree only (`scan.rs`); production `INSERT INTO media_files` exists **only in tests** (`stream.rs`, `playback.rs`). Probe results are discarded after success (no stream rows).

OpenAPI: `/stream/{id}` id is **`media_files.id`**. UI sends **`movie.id`** (`mediaId: movie.id`). Catalog IDs look like `movie:{library}:{title}:{year}`; session tests use `abc`. Without a shared id strategy, catalog Play cannot hit a real stream.

No `POST /api/libraries/:id/scan` (or equivalent). Task 11 Step 5 required “add folder, **scan**, grid, play.” UI has add-library only.

### Range streaming

`stream.rs`: no Range → `read_to_end` into `Vec` (full file in RAM); Range → `seek` + `read_exact` into a sized `Vec` (entire requested span in RAM), then 206 + `Content-Range` + `Accept-Ranges`. Parser handles suffix / open end / 416. **200 omits `Accept-Ranges`** (OpenAPI documents it). Sync `File` I/O on the async handler. Fine for `tiny.bin`; not a movie/mpv Range pipe.

---

## Quality

| Rule | Result |
|------|--------|
| `thiserror` in `media-core` / `media-db` | ✅ `ProbeError`, `ScanError`, `DbError` |
| `anyhow` only in `media-server` and Tauri bin | ⚠️ dep on `media-server`, **never used**; Tauri bin uses `.expect` on `run()`, no `anyhow` |
| No `unwrap` in library crate **src** | ✅ (tests/`progress` `unwrap_or` OK) |
| TS named types, no `React.FC` | ✅ `export function App`; React `^19.2.8` |
| Exhaustive `switch` + `never` | ✅ `resolvePlayableUrl` on `PlaybackModeDto`; Rust `LibraryKind` matches compiler-exhaustive |
| Bind `127.0.0.1` only | ⚠️ specified, not implemented |
| No TS barrel `index.ts` | ✅ direct imports; crate `pub use` re-exports are OK |
| No pairing / LAN / transcode / TMDB | ✅ |

---

## Findings

### Important (block Approved)

1. **FakePlayer / MpvPlayer / sidecar lifecycle missing**  
   - Files: locked `apps/desktop/src-tauri/src/sidecar.rs`, `player.rs` — **absent**; `apps/desktop/src-tauri/src/lib.rs` (shell plugin only); `tauri.conf.json` `externalBin`; `capabilities/default.json`.  
   - Why: README + Goal + Architecture + Task 11 require sidecar + mpv (or FakePlayer tests) loading the stream URL. Task 12 not owning them does not remove Slice 1 acceptance.  
   - Fix (still Slice 1): TDD `FakePlayer`; spawn sidecar; poll `/health`; wire Play → `MediaPlayer::load`; then `MpvPlayer` IPC.

2. **`media-server` binary does not bind `127.0.0.1:32400`**  
   - File: `crates/media-server/src/main.rs` (`fn main() {}`).  
   - Why: OpenAPI servers and `apps/desktop/src/config/mediaServer.ts` assume loopback:32400. Task 7 oneshot tests do not replace a listening sidecar process.  
   - Fix: Tokio/Axum listen on **127.0.0.1 only**; use reserved `anyhow` in `main`.

3. **Scan never writes `media_files`; Play uses catalog `movie.id` as stream id**  
   - Files: `crates/media-core/src/scan.rs` (catalog upserts only); `crates/media-server/src/routes/stream.rs` / `playback.rs` (lookup `media_files.id`); `apps/desktop/src/App.tsx` (`mediaId: movie.id`); `packages/api-spec/openapi.yaml` (`media_files.id`).  
   - Why: After add-library + scan of Heat, movies exist but `/stream` and session stay `unavailable` / 404.  
   - Fix: Persist `media_files` (+ optional stream rows) on scan; define whether `mediaId` is movie id or file id and make UI/OpenAPI/session consistent.

4. **`GET /stream/:id` RAM-buffers the response body**  
   - File: `crates/media-server/src/routes/stream.rs` (200 `read_to_end`; 206 `read_exact` into `Vec<u8>`).  
   - Why: Slice 1 play is mpv Range against real mkv/mp4, not 26-byte `tiny.bin`. Full-file / open-ended ranges will OOM or stall.  
   - Fix: Stream `Body` off blocking/async file IO; keep 206 `Content-Range`; set `Accept-Ranges` on 200.

5. **No scan HTTP route or desktop Scan action**  
   - Files: `crates/media-server/src/app.rs` (no scan); `apps/desktop/src/App.tsx` (add library only); `scan_library` only in `media-core` (+ test `DbCatalog`).  
   - Why: Goal/README and Task 11 Step 5 require scan from the Windows app. Libraries can be registered and never indexed.  
   - Fix: Slice 1 scan trigger (HTTP or Tauri command calling `scan_library`) + UI control; invalidate movies query.

### Minor

1. **Blocking `Path::is_file` (and sync `File` open/read) on the async runtime** — `playback.rs` ~79; `stream.rs` 41–70. Use `spawn_blocking` / async fs.  
2. **`mediaKind` accepted and ignored** — `playback.rs` `let _kind = body.media_kind`. Fine for DirectPlay-only until episode play.  
3. **200/416 stream paths and HTTP Unavailable session untested** — only 206 + DirectPlay oneshot.  
4. **416 lacks `Content-Range: bytes */size`** — RFC 7233.  
5. **Locked `ShowDto` / `SeasonDto` / `EpisodeDto` missing from OpenAPI and `types.ts`**.  
6. **Client uses `as LibraryDto[]` / unchecked JSON** — Task 10 noted.  
7. **No UI test for `unavailable` / missing URL**; `createClient` recreated each render.  
8. **`files_seen` never asserted**; kind/parse mismatches silently skipped after probe.

### Nit

1. **Unused `anyhow` on `media-server`** — `Cargo.toml` lists it; `src/` has zero uses.  
2. **`std::mem::forget(tempdir)`** in media-db / media-server / media-core test pools — intentional leak; prefer `(pool, TempDir)` guard.  
3. Dual `export function App` + `export default App`.  
4. Probe `codec_type` match `_ => {}` (strings, not a TS union).  
5. `capabilities/default.json` still says “sidecar stub for later tasks.”  
6. Task 12 git table listed `76d54bc`; HEAD is amended `51d2ef8` (ledger already notes).

---

## Recommended next work

### Still Slice 1 (do not start Slices 2–7)

1. Bind `media-server` to `127.0.0.1:32400` (`anyhow` in `main`).  
2. Scan → `media_files` (+ id contract with session/UI/OpenAPI).  
3. Scan trigger + desktop Scan control.  
4. `sidecar.rs`: spawn `externalBin`, poll `/health`.  
5. `player.rs`: `MediaPlayer` + `FakePlayer` tests, then `MpvPlayer`; wire `onPlay`.  
6. Stream without full-body RAM buffer; `spawn_blocking` for FS.  
7. Drop or use `anyhow`; optional 200/416/Unavailable tests.

### Queued Slice 2+

- Slice 2: LAN bind, pairing, tray (not loopback-only).  
- Slice 3–4: Expo / Android TV (README stubs only — correct).  
- Slice 5: `targetDeviceId` (already noted in OpenAPI).  
- Slice 6: replace `decide_direct_play` guts; transcode/HLS.  
- Slice 7: metadata, music, Mac, iOS.  
- Progress HTTP is DB-only today — not Slice 1 README acceptance; leave until a later slice unless Play needs resume.

---

## Strengths (keep)

- Locked domain types (filename, Probe, LibraryRecord, PlaybackPlan, DTO names) are stable for later slices.  
- Axum route set matches OpenAPI six paths; contract test locks them.  
- TDD public-seam tests exist for parse / probe / repos / scan / Range / session / client / UI chrome.  
- `thiserror` in libraries; no TS barrels; Play mode switch is exhaustive with `never`.  
- No Slice 2–7 product scaffolding beyond placeholder READMEs.

---

**Verification:** Relied on Task 12 gate (**GATE PASSED**, `.superpowers/sdd/verify-gate-task-12.log`: workspace tests, src-tauri check, desktop 8/8, api-spec 1/1). This closeout did not re-run the gate or `tauri dev`.

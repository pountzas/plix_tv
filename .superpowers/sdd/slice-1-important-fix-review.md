# Slice 1 Important-fix re-review

**Date:** 2026-09-20  
**Branch:** `feat/slice-1-windows-desktop` (name unchanged)  
**HEAD:** `454cda75c481020dcfc6ae2217b66004b5b91f5d`  
**BASE:** `51d2ef80afe074b38f821c8bc11c16f7b6224301` (merge-base with HEAD = BASE)  
**Plan:** `docs/plans/2026-09-19-slice-1-windows-desktop.md`  
**Prior review:** `.superpowers/sdd/slice-1-final-review.md` (Changes requested, 5 Important)  
**Fix report:** `.superpowers/sdd/slice-1-important-fix-report.md`  
**Diff:** `.superpowers/sdd/review-package-slice-1-important-fix.diff` (34 files, +924/−43)  
**Gate:** PASSED — `.superpowers/sdd/verify-gate-slice-1-important-fix.log`

**Nested explore (new leaf, no recurse):** [`15dd5fba-c19c-4905-856c-00f6b8647713`](15dd5fba-c19c-4905-856c-00f6b8647713) (composer-2.5-fast). Did not reuse `f35118a4`, `44fff0cf`, or `d667c75d`.

Read-only except this file and `progress.md`. No product-code edits. No commit / push. Slices 2–7 not started.

---

## Verdict

**Approved**

All five original Importants are **closed** in code (not report-only). Remaining gaps are Minor/Nit. `MpvPlayer` is **not** reopened as Important: locked tree names `player.rs` / `MediaPlayer`; Task 11 Step 1 is FakePlayer TDD; production mpv IPC is Step 3 after the fake exists. In-tree sidecar **exe** is **not** required by Task 0 (gitignored placeholders + README “do not commit real binaries”).

**Shippable for Windows desktop loopback play?** **Yes** — add library → Scan → Play session → `GET /stream/:id` Range on `127.0.0.1:32400` → `player_load` / FakePlayer stores the URL. Operator still copies a locally built `media-server-<triple>.exe` into `binaries/` (gitignored). Watching pixels in mpv is leftover Minor, not a Slice 1 re-block.

---

## Coverage table (original Important → status)

| # | Original Important | Status | Evidence (file pointers) |
|---|--------------------|--------|--------------------------|
| 1 | FakePlayer / MpvPlayer / sidecar lifecycle missing | **Closed** (MpvPlayer leftover = Minor) | `apps/desktop/src-tauri/src/player.rs` — `MediaPlayer` + `FakePlayer::load` stores URL; test `fake_player_load_stores_stream_url` asserts `http://127.0.0.1:32400/stream/abc` (not empty `Ok(())` stubs). `sidecar.rs` — `spawn_media_server` + `wait_for_health` on `127.0.0.1:32400`. `lib.rs` — setup spawn, `player_load` command, `AppPlayer(Mutex<FakePlayer>)`. `apps/desktop/src/main.tsx` — `onPlay` → `invoke('player_load', { url })`. No `MpvPlayer` type. |
| 2 | `media-server` binary does not bind `127.0.0.1:32400` | **Closed** | `crates/media-server/src/main.rs` — `anyhow::Result`, `serve(pool, loopback_addr())`. `server.rs` — `LOOPBACK_BIND = "127.0.0.1:32400"`; refuse `!is_loopback()`; post-bind check `bound.ip() == 127.0.0.1`. Tests: `loopback_addr_is_127_0_0_1_port_32400`, `serve_refuses_non_loopback_bind` (`0.0.0.0:32401`). No `0.0.0.0` listen path. |
| 3 | Scan never writes `media_files`; Play uses catalog `movie.id` as stream id | **Closed** | `scan.rs` movie branch: `CatalogMediaFile { id: record.id }` (stable movie id); TV branch: `id: episode.id`. `media-db` `upsert_media_file`. `DbCatalog` adapter. Core test `scan_movies_library_upserts_heat` `SELECT path FROM media_files WHERE id = ?` bound to movie id. HTTP `post_scan_upserts_movies_and_media_files_for_playback` session `mediaId` = movie id → `/stream/{movie_id}`. `App.tsx` `mediaId: movie.id`. OpenAPI `/stream/{id}`: “same id as catalog movie/episode”. Crate cycle: `media-core` runtime deps have **no** `media-db` (`dev-dependencies` only); `Catalog` + `ScanLibrary` seam remains. |
| 4 | `GET /stream/:id` RAM-buffers the response body | **Closed** | `stream.rs`: `tokio::fs::File` + `ReaderStream` + `Body::from_stream`; Range uses `seek` + `AsyncReadExt::take(len)` (chunked, `tokio-util` default 4096). **No** `read_to_end` / `read_exact` into `Vec<u8>` in crate src. 200 and 206 set `Accept-Ranges: bytes`. Existing `stream_range_first_five_bytes` still 206 / `bytes 0-4/26` / `abcde`. |
| 5 | No scan HTTP route or desktop Scan action | **Closed** | `app.rs` `POST /api/libraries/{id}/scan`. `routes/scan.rs` + `get_library` 404. OpenAPI path + `ScanSummaryDto`; contract test set includes scan. Desktop `scanLibrary` client, Scan button, `invalidateQueries(['movies'])`. `App.test.tsx` `Scan Films` → `scanLibrary('lib-1')`. |

---

## Mandate checks (not rubber-stamped)

| Check | Result |
|-------|--------|
| FakePlayer tests vs empty trait stubs | **Real.** `load` writes `loaded_url`; pause/resume/seek mutate fields. |
| `127.0.0.1` only | **Yes** for listen: `LOOPBACK_BIND`, refuse non-loopback, sidecar `HEALTH_HOST`. Desktop client base URL unchanged. |
| Range incremental | **Yes.** Streamed body; open-ended range is still `take` + `ReaderStream`, not a full-span `Vec`. |
| Scan id alignment | **Yes** for movies (UI Play path). Episode files use episode id in `scan.rs`; TV scan test does **not** assert `media_files` (Minor). |
| UI scan wired | **Yes.** Button + client + OpenAPI + invalidation. |
| Crate cycle | **No runtime cycle.** `media-db` → `media-core`; `media-core` lists `media-db` only under `[dev-dependencies]`. |
| 0-byte sidecar stub | **Minor, not Important.** Git tracks `binaries/.gitkeep` + `README.md` only. `.gitignore` `apps/desktop/src-tauri/binaries/*` (Task 0: “do not vendor real bins”). Plan Task 0 is `externalBin` **stub**; Task 11 requires `bundle.externalBin` name, not a committed PE. Gate: gitignored 0-byte placeholder → os 193; local `cargo build -p media-server --release` copy → `/health` 200. Working tree currently has a ~5MB **untracked** local copy (not in git). |
| `MpvPlayer` | **Minor, not Important.** Locked tree: `player.rs` / `MediaPlayer`. Task 11 Step 1–4 green **fake**; Step 3 production IPC after fake. `third_party/README.md` is an mpv drop zone (gitignored `*.exe`), same pattern as sidecar bins. |

---

## New findings

### Important

None.

### Minor

1. **No `MpvPlayer` / mpv IPC.** Play stores the loopback URL and shows `Playing: {url}`. Plan Task 11 Step 3 / Goal still name mpv; do not block this re-review after FakePlayer exists.  
2. **Runnable sidecar not in git.** Clone + `tauri dev` without a local `media-server-<triple>.exe` fails spawn (os 193). Documented Task 0 / `binaries/README.md`.  
3. **Sidecar readiness is TCP connect, not `GET /health`.** `wait_for_health` uses `TcpStream::connect((HEALTH_HOST, HEALTH_PORT))`. Task 11 text said poll `/health`. `CommandChild` / event `Receiver` from `shell().sidecar().spawn()` are dropped; Tauri 2.3.6 `CommandChild` has **no** Drop-kill (explicit `.kill()` only). Gate `/health` 200 while the app ran supports “process lives.” Orphan-after-exit / no retained child for shutdown remains.  
4. **Setup does not await sidecar.** `lib.rs` `async_runtime::spawn` returns immediately; UI can race first REST calls (Query default retries may hide this).  
5. **`health_host_is_loopback_only` is tautological** (`assert_eq!(HEALTH_HOST, "127.0.0.1")`). Real bind refusal is in `media-server` tests.  
6. **TV `media_files` unasserted.** `scan_tv_library_upserts_the_bear_s02e04` checks show tree only.  
7. **Client Vitest has no `scanLibrary` fetch test**; App scan test does not assert movies refetch.  
8. **Leftover from prior Minors (unchanged):** 200/416 stream paths untested; 416 lacks `Content-Range: bytes */size`; `ShowDto` / TV HTTP still absent; `mediaKind` ignored; `files_seen` not asserted; sync `std::fs` walk inside async `scan_library`.

### Nit

1. Production scan uses `SkipProbe` (always empty streams; no ffprobe). Fine for DirectPlay.  
2. `PlayerError::Message` unused until mpv.  
3. `std::mem::forget(tempdir)` still in several test pools.  
4. Dual `export function App` + `export default App`.  
5. `wait_for_health` sleeps on a worker (`thread::sleep` inside spawned task).

---

## Quality (spot)

| Rule | Result |
|------|--------|
| `thiserror` in media-core / media-db | ✅ |
| `anyhow` in media-server `main` / `serve` | ✅ used |
| No `unwrap!` in crate `src` | ✅ |
| Bind `127.0.0.1` only | ✅ implemented + tested refuse |
| No TS barrels / no `React.FC` | ✅ |
| Exhaustive `switch` + `never` on play mode | ✅ unchanged |
| No pairing / LAN / transcode / TMDB | ✅ |

---

## Recommended next (do not start Slices 2–7 from this review)

- Optional: `MpvPlayer` JSON IPC + retain sidecar `CommandChild` for app-exit kill; HTTP `/health` wait.  
- Copy/build sidecar into `binaries/` locally for `tauri dev` (do not commit the exe).  
- Optional tests: TV `media_files` id, 200/416, `scanLibrary` client.

**Do not** LAN-bind, pairing, Expo, TV app, transcode, or metadata from this closeout.

---

**Verification relied on:** GATE PASSED log (workspace 26/26, src-tauri 2/2, desktop 9/9, api-spec 1/1; tauri smoke `/health` 200 with local sidecar). This re-review did not re-run the gate.

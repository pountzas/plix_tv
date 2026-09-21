# Slice 1 Important findings fix report

**Status:** DONE  
**Branch:** `feat/slice-1-windows-desktop`  
**Commit:** `454cda7` (`fix(slice-1): complete loopback play path with scan, stream, and sidecar`)  
**Nested explore:** `f35118a4-aae9-4949-a7cf-88a1e3d4ab1b`, `44fff0cf-f5ad-4d96-95ff-c00969cb18be` (parent session; this worker inlined explore + Context7 `/tauri-apps/tauri-docs` 2.11 sidecar)

## Finding 1 — FakePlayer / sidecar

| Cycle | RED | GREEN |
|-------|-----|-------|
| `player.rs` FakePlayer load URL | `cargo test fake_player_load_stores_stream_url` (missing impl) | trait + FakePlayer; test pass |
| Sidecar loopback | `sidecar::tests::health_host_is_loopback_only` | `127.0.0.1:32400` poll + spawn in `lib.rs` setup |
| Play wire | existing `App.test.tsx` play callback | `main.tsx` `invoke('player_load')` |

**Note:** `MpvPlayer` IPC deferred; FakePlayer wired for Slice 1 play path.

## Finding 2 — media-server bind

| Cycle | RED | GREEN |
|-------|-----|-------|
| Loopback only | `bind::serve_refuses_non_loopback_bind` | `server::serve` rejects non-loopback |
| Address | `loopback_addr_is_127_0_0_1_port_32400` | `LOOPBACK_BIND` + `main` uses `anyhow` |

## Finding 3 — scan → media_files + id contract

| Cycle | RED | GREEN |
|-------|-----|-------|
| Core scan | extended `scan_movies_library_upserts_heat` (media_files assert) | `CatalogMediaFile` + upsert; id = movie/episode id |
| HTTP + play | `post_scan_upserts_movies_and_media_files_for_playback` | `POST /api/libraries/{id}/scan` |

## Finding 4 — Range stream without RAM buffer

| Cycle | RED | GREEN |
|-------|-----|-------|
| Partial content | existing `stream_range_first_five_bytes` | `tokio::fs::File` + `ReaderStream` + `Accept-Ranges` on 200 |

## Finding 5 — scan HTTP + UI

| Cycle | RED | GREEN |
|-------|-----|-------|
| API | `scan_api` integration test | route + OpenAPI + contract test |
| UI | `App.test.tsx` scan button | `scanLibrary` client + Scan button |

## Tests run

- `cargo test --workspace` — pass  
- `cargo test` in `apps/desktop/src-tauri` — pass (FakePlayer + sidecar unit)  
- `npm test` desktop — 9/9  
- `npm test` api-spec — 1/1  

## Leftover Minors (unchanged)

Blocking sync I/O fully gone only on playback `is_file` (stream uses async fs). No `MpvPlayer`. 200/416 extra tests, 416 `Content-Range */size`, Show DTOs, UI unavailable test, `files_seen` asserts, unused `PlayerError::Message` until Mpv.

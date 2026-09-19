---
name: Plix TV Windows V1
overview: "Slice 1 of 7 — agent-ready TDD plan. Windows sidecar + Tauri player. Do not implement Slices 2–7. Shared file tree and types below are the contract later slices must reuse."
todos:
  - id: s1-t0-workspace
    content: "Task 0: Cargo/Tauri/Vite workspace + Context7 pin (config exception, no prod logic)"
    status: pending
  - id: s1-t1-filename
    content: "Tasks 1–2: TDD parse_media_file_name for movies and SxxExx episodes"
    status: pending
  - id: s1-t3-probe-db-scan
    content: "Tasks 3–6: TDD Probe trait, SQLite repos, scan_library fixture"
    status: pending
  - id: s1-t7-api-stream
    content: "Tasks 7–9: TDD Axum health/libraries/catalog, Range /stream/:id, playback session"
    status: pending
  - id: s1-t10-desktop
    content: "Tasks 10–12: TDD API client, browse+play UI, mpv FakePlayer, OpenAPI + app stubs"
    status: pending
isProject: false
---

# Plix TV Slice 1 Implementation Plan (Windows server + desktop)

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development (recommended) or executing-plans. REQUIRED: personal TDD skill (`tdd-run.mjs`). REQUIRED: Context7 after versions are pinned. Implement **this slice only**. Commit only if the user asked.

**Goal:** Empty `plix_tv` repo becomes a Windows app that adds movie/TV folders, scans, browses, and plays via mpv through `GET /stream/:id` Range on loopback.

**Architecture:** `media-server.exe` (Axum + SQLite) is a Tauri sidecar. React UI talks REST. mpv loads the stream URL, not a file path.

**Tech stack:** Rust 2021/2024 (from current Cargo docs), Axum 0.8.x if still current at install, Tokio, SQLx sqlite, Tauri 2, React + Vite + TanStack Query + Zustand, Vitest, bundled ffprobe + mpv.

## Sibling plans (do not implement)

- **Slice 1 (this file)**
- [Slice 2 — LAN, pairing, tray](2026-09-19-slice-2-lan-pairing.md)
- [Slice 3 — Expo Android phone](2026-09-19-slice-3-expo-phone.md)
- [Slice 4 — Kotlin Android TV](2026-09-19-slice-4-android-tv.md)
- [Slice 5 — Phone-to-TV](2026-09-19-slice-5-cast-to-tv.md)
- [Slice 6 — Direct play vs transcode](2026-09-19-slice-6-transcode.md)
- [Slice 7 — Metadata, music, Mac, iOS](2026-09-19-slice-7-metadata-clients.md)
- [CI/CD — Actions, release-please, updater, EAS](2026-09-19-slice-ci-cd.md) — start with Slice 1 desktop jobs; copy [reach-Panel](https://github.com/pountzas/reach-Panel)

## Global constraints

- Iron law: no production code without a failing test first. Config/generated exception only for Task 0 manifests, `tauri.conf.json`, capabilities, SQL migration files as schema, Tauri bindings, copying binaries.
- Red/green via:

```powershell
node $env:USERPROFILE\.cursor\skills\test-driven-development\scripts\tdd-run.mjs --cwd "E:\c backup 4 10 25\code\12. win-mac apps\plix_tv" --cmd "<cmd>" --expect red
```

- Tests at public seams only. No tautologies. Mock OS boundaries only (`Probe`, `MediaPlayer`, ffmpeg process).
- `thiserror` in `media-core` / `media-db`; `anyhow` only in `media-server` and Tauri bin. No `unwrap` in library crates.
- Named TS types after imports; no `React.FC`; exhaustive `switch` + `never`; no barrel files.
- Bind `127.0.0.1` only. No pairing, transcode, TMDB, music, LAN.
- After `cargo add` / `npm i`, Context7: `/tauri-apps/tauri-docs` sidecar, `/tokio-rs/axum` responses, `/reactjs/react.dev` matching installed React, `/websites/doc_rust-lang_cargo` workspace.
- Desktop React version: use APIs the installed `react` actually exports (`Activity` only if 19.2+).

---

## Locked file tree (Slices 2–7 reuse these paths)

- Create: `Cargo.toml` — workspace members `crates/media-core`, `crates/media-db`, `crates/media-server`
- Create: `crates/media-core/src/lib.rs` — module exports
- Create: `crates/media-core/src/filename.rs` — `parse_media_file_name`
- Create: `crates/media-core/src/probe.rs` — `Probe` trait + ffprobe JSON mapping
- Create: `crates/media-core/src/scan.rs` — `scan_library`
- Create: `crates/media-core/src/playback.rs` — `decide_direct_play` (Slice 6 replaces guts)
- Create: `crates/media-core/tests/filename.rs`
- Create: `crates/media-core/tests/probe.rs`
- Create: `crates/media-core/tests/scan.rs`
- Create: `crates/media-db/migrations/001_init.sql`
- Create: `crates/media-db/src/lib.rs`
- Create: `crates/media-db/src/error.rs`
- Create: `crates/media-db/src/libraries.rs`
- Create: `crates/media-db/src/catalog.rs` — movies/shows/episodes
- Create: `crates/media-db/src/progress.rs`
- Create: `crates/media-db/tests/repos.rs`
- Create: `crates/media-server/src/main.rs`
- Create: `crates/media-server/src/app.rs` — `Router` factory for tests
- Create: `crates/media-server/src/state.rs`
- Create: `crates/media-server/src/routes/health.rs`
- Create: `crates/media-server/src/routes/libraries.rs`
- Create: `crates/media-server/src/routes/catalog.rs`
- Create: `crates/media-server/src/routes/playback.rs`
- Create: `crates/media-server/src/routes/stream.rs`
- Create: `crates/media-server/tests/api.rs`
- Create: `crates/media-server/tests/stream.rs`
- Create: `packages/api-spec/openapi.yaml`
- Create: `apps/desktop/` — Vite + Tauri 2 app
- Create: `apps/desktop/src/api/client.ts`
- Create: `apps/desktop/src/api/client.test.ts`
- Create: `apps/desktop/src/api/types.ts`
- Create: `apps/desktop/src-tauri/src/sidecar.rs`
- Create: `apps/desktop/src-tauri/src/player.rs` — `MediaPlayer` trait
- Create: `apps/mobile/README.md`
- Create: `apps/android-tv/README.md`
- Create: `third_party/README.md` — how to place `ffprobe.exe`, `mpv.exe` (ffmpeg optional until Slice 6)

---

## Locked types (do not rename in later slices)

```rust
// crates/media-core/src/filename.rs
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LibraryKind {
    Movies,
    Tv,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ParsedMovie {
    pub title: String,
    pub year: Option<u16>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ParsedEpisode {
    pub show_title: String,
    pub season: u16,
    pub episode: u16,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ParsedMediaName {
    Movie(ParsedMovie),
    Episode(ParsedEpisode),
    Unrecognized,
}

pub fn parse_media_file_name(file_name: &str) -> ParsedMediaName

// crates/media-core/src/playback.rs — Slice 1 only DirectPlay | Unavailable
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum PlaybackMode {
    DirectPlay,
    Unavailable,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PlaybackPlan {
    pub mode: PlaybackMode,
    pub url_path: Option<String>,
    pub reason: Option<String>,
}

pub fn decide_direct_play(file_exists: bool, media_id: &str) -> PlaybackPlan
```

JSON (`packages/api-spec/openapi.yaml` and `apps/desktop/src/api/types.ts`):

- `LibraryDto`: `{ id: string, name: string, kind: "movies" | "tv", path: string }`
- `MovieDto`: `{ id: string, title: string, year: number | null, libraryId: string }`
- `ShowDto`: `{ id: string, title: string, libraryId: string }`
- `SeasonDto`: `{ id: string, showId: string, seasonNumber: number }`
- `EpisodeDto`: `{ id: string, seasonId: string, episodeNumber: number, title: string | null }`
- `PlaybackSessionRequest`: `{ mediaId: string, mediaKind: "movie" | "episode" }`
- `PlaybackSessionResponse`: `{ mode: "direct_play" | "unavailable", url: string | null, reason: string | null }`
- Slice 5 adds optional `targetDeviceId` and `clientCapabilities` without renaming these fields

---

### Task 0: Workspace + Context7 pin

**Files:** `Cargo.toml`, crate `Cargo.toml`s, `apps/desktop` Tauri/Vite manifests, `.gitignore`

**Interfaces:** none yet (config exception).

- [ ] **Step 1:** Create workspace crates with empty `lib.rs` / `fn main() {}` and a Tauri 2 + Vite React app under `apps/desktop`. Fetch Context7 for Tauri 2 sidecar `externalBin` and Cargo workspaces before writing `tauri.conf.json`.
- [ ] **Step 2:** `cargo test --workspace` and `npm test` in desktop (placeholder) succeed. No domain logic.
- [ ] **Step 3:** Document `third_party/` binary names: `ffprobe.exe`, `mpv.exe`.

---

### Task 1: Parse movie file names

**Files:**
- Create: `crates/media-core/src/filename.rs`
- Create: `crates/media-core/tests/filename.rs`
- Modify: `crates/media-core/src/lib.rs` — `pub mod filename; pub use filename::parse_media_file_name;`

**Interfaces:**
- Produces: `parse_media_file_name(file_name: &str) -> ParsedMediaName`

- [ ] **Step 1: Write the failing test**

```rust
use media_core::{parse_media_file_name, ParsedMediaName, ParsedMovie};

#[test]
fn parses_movie_title_and_year() {
    let name = parse_media_file_name("Dune.Part.Two.2024.mkv");
    assert_eq!(
        name,
        ParsedMediaName::Movie(ParsedMovie {
            title: "Dune Part Two".to_string(),
            year: Some(2024),
        })
    );
}
```

- [ ] **Step 2: Run red**

```powershell
node $env:USERPROFILE\.cursor\skills\test-driven-development\scripts\tdd-run.mjs --cwd "E:\c backup 4 10 25\code\12. win-mac apps\plix_tv" --cmd "cargo test -p media-core parses_movie_title_and_year -- --nocapture" --expect red
```

Expected: `status: fail` (function missing or wrong title), not compile `error` after the function exists as `unimplemented!()`.

- [ ] **Step 3: Minimal implementation** of dots-to-spaces + `(year)` or `.YEAR.` before extension.
- [ ] **Step 4: Green** same command `--expect green`.
- [ ] **Step 5:** Add `parses_movie_folder_style_name` for `Dune Part Two (2024).mkv` in a **new** red-green cycle (do not bulk tests).

---

### Task 2: Parse TV episode names

**Files:** Modify `crates/media-core/src/filename.rs`, `crates/media-core/tests/filename.rs`

**Interfaces:** same function; `ParsedMediaName::Episode`

- [ ] **Step 1: Failing test**

```rust
#[test]
fn parses_show_season_episode() {
    let name = parse_media_file_name("The.Bear.S02E04.mkv");
    assert_eq!(
        name,
        ParsedMediaName::Episode(ParsedEpisode {
            show_title: "The Bear".to_string(),
            season: 2,
            episode: 4,
        })
    );
}
```

- [ ] **Step 2:** `tdd-run` `--cmd "cargo test -p media-core parses_show_season_episode -- --nocapture"` `--expect red`
- [ ] **Step 3:** Implement `SxxExx` / `sxxexx` branch **before** the movie-year branch if both could match.
- [ ] **Step 4:** Green.
- [ ] **Step 5:** Separate cycle: `returns_unrecognized_for_random_file` → `ParsedMediaName::Unrecognized`.

---

### Task 3: Probe JSON mapping

**Files:** `crates/media-core/src/probe.rs`, `crates/media-core/tests/probe.rs`

**Interfaces:**

```rust
pub trait Probe {
    fn probe(&self, path: &std::path::Path) -> Result<ProbeResult, ProbeError>;
}

pub struct ProbeResult {
    pub container: String,
    pub duration_ms: Option<u64>,
    pub video: Vec<VideoStream>,
    pub audio: Vec<AudioStream>,
    pub subtitles: Vec<SubtitleStream>,
}

pub struct VideoStream { pub index: u32, pub codec: String, pub width: Option<u32>, pub height: Option<u32> }
pub struct AudioStream { pub index: u32, pub codec: String, pub language: Option<String> }
pub struct SubtitleStream { pub index: u32, pub codec: String, pub language: Option<String> }

pub fn probe_result_from_ffprobe_json(json: &str) -> Result<ProbeResult, ProbeError>
```

- [ ] **Step 1: Failing test** with a **literal** ffprobe-like JSON snippet (one video h264, one audio aac) and assert `codec == "h264"`, `codec == "aac"`.
- [ ] **Step 2:** Red `cargo test -p media-core probe_result_from_ffprobe_json_reads_h264_aac`
- [ ] **Step 3:** Parse only `streams[].codec_type` / `codec_name`.
- [ ] **Step 4:** Green.
- [ ] **Step 5:** `FakeProbe` implementing `Probe` for scanner tests (next task). Do not spawn ffprobe until scanner integration.

---

### Task 4: SQLite libraries repo

**Files:** `crates/media-db/migrations/001_init.sql`, `crates/media-db/src/libraries.rs`, `crates/media-db/tests/repos.rs`

**Interfaces:**

```rust
pub struct LibraryRecord {
    pub id: String,
    pub name: String,
    pub kind: media_core::LibraryKind,
    pub path: String,
}

pub async fn insert_library(pool: &sqlx::SqlitePool, rec: &LibraryRecord) -> Result<(), DbError>
pub async fn list_libraries(pool: &sqlx::SqlitePool) -> Result<Vec<LibraryRecord>, DbError>
```

SQL tables in `001_init.sql`: `libraries`, `movies`, `shows`, `seasons`, `episodes`, `media_files`, `video_streams`, `audio_streams`, `subtitle_streams`, `playback_progress`.

- [ ] **Step 1: Test** temp file DB, `insert_library` + `list_libraries` equals one movies library named `"Films"` path `C:\\Media\\Movies`.
- [ ] **Step 2:** Red `cargo test -p media-db insert_then_list_libraries`
- [ ] **Step 3:** Minimal SQLx.
- [ ] **Step 4:** Green.

---

### Task 5: Catalog + progress repos

**Files:** `crates/media-db/src/catalog.rs`, `crates/media-db/src/progress.rs`, tests in `repos.rs`

**Interfaces:**

```rust
pub async fn upsert_movie(pool: &SqlitePool, movie: &MovieRecord) -> Result<(), DbError>
pub async fn get_movie(pool: &SqlitePool, id: &str) -> Result<Option<MovieRecord>, DbError>
pub async fn upsert_show_tree(pool: &SqlitePool, show: &ShowRecord, season: &SeasonRecord, episode: &EpisodeRecord) -> Result<(), DbError>
pub async fn put_progress(pool: &SqlitePool, media_id: &str, position_ms: u64) -> Result<(), DbError>
pub async fn get_progress(pool: &SqlitePool, media_id: &str) -> Result<Option<u64>, DbError>
```

- [ ] **Step 1:** Test upsert movie `"Heat"` year `1995` then `get_movie`.
- [ ] **Step 2:** Red.
- [ ] **Step 3:** Implement movies only.
- [ ] **Step 4:** Green.
- [ ] **Step 5:** New cycles for show tree and `put_progress` / `get_progress` (`12345` ms).

---

### Task 6: `scan_library`

**Files:** `crates/media-core/src/scan.rs`, `crates/media-core/tests/scan.rs`, fixture dir `crates/media-core/tests/fixtures/lib/Movies/Heat (1995).mkv` (empty file) and `.../Shows/The Bear/Season 02/The.Bear.S02E04.mkv`

**Interfaces:**

```rust
pub async fn scan_library<P: Probe>(
    pool: &sqlx::SqlitePool,
    library: &LibraryRecord,
    probe: &P,
) -> Result<ScanSummary, ScanError>

pub struct ScanSummary { pub files_seen: u32, pub movies_upserted: u32, pub episodes_upserted: u32 }
```

- [ ] **Step 1:** Test with `FakeProbe` returning empty streams; assert `movies_upserted == 1` and `episodes_upserted == 1` after scan of fixture root **split into two libraries** (movies path vs tv path) — or one test per kind. Start with movies-only: `movies_upserted == 1`, `get_movie` title `"Heat"`.
- [ ] **Step 2:** Red `cargo test -p media-core scan_movies_library_upserts_heat`
- [ ] **Step 3:** Walk `*.mkv|*.mp4|*.avi`, parse name, upsert.
- [ ] **Step 4:** Green.
- [ ] **Step 5:** Separate TV scan test.

---

### Task 7: Axum health + libraries + catalog

**Files:** `crates/media-server/src/app.rs`, route files, `crates/media-server/tests/api.rs`

**Interfaces:** `pub fn app(state: AppState) -> Router` for `oneshot` tests.

- [ ] **Step 1:** `GET /health` returns `200` body `{"status":"ok"}`.
- [ ] **Step 2:** Red `cargo test -p media-server health_ok`
- [ ] **Step 3:** Implement health.
- [ ] **Step 4:** Green.
- [ ] **Step 5:** New cycles: `POST /api/libraries` then `GET /api/libraries` JSON `kind: "movies"`; `GET /api/movies` after scan or insert. Use `tower::ServiceExt::oneshot`. Bind not required.

---

### Task 8: HTTP Range stream

**Files:** `crates/media-server/src/routes/stream.rs`, `crates/media-server/tests/stream.rs`, fixture `crates/media-server/tests/fixtures/tiny.bin` (exact bytes `abcdefghijklmnopqrstuvwxyz`)

**Interfaces:** `GET /stream/:id` looks up `media_files.path` by id.

- [ ] **Step 1: Failing test** insert file id `file1` pointing at fixture; request `Range: bytes=0-4`; assert status `206`, `Content-Range: bytes 0-4/26`, body `abcde`.
- [ ] **Step 2:** Red `cargo test -p media-server stream_range_first_five_bytes`
- [ ] **Step 3:** Implement 206 / 200 full / 416.
- [ ] **Step 4:** Green.

---

### Task 9: Playback session (direct play only)

**Files:** `crates/media-core/src/playback.rs`, `crates/media-server/src/routes/playback.rs`, tests

**Interfaces:** `decide_direct_play` + `POST /api/playback/session`

- [ ] **Step 1:**

```rust
#[test]
fn decide_direct_play_when_file_exists() {
    let plan = decide_direct_play(true, "abc");
    assert_eq!(plan.mode, PlaybackMode::DirectPlay);
    assert_eq!(plan.url_path.as_deref(), Some("/stream/abc"));
}
```

- [ ] **Step 2:** Red `cargo test -p media-core decide_direct_play_when_file_exists`
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Green.
- [ ] **Step 5:** `decide_unavailable_when_missing` reason `"file_not_found"`. Then HTTP test: POST body `{"mediaId":"abc","mediaKind":"movie"}` → `{"mode":"direct_play","url":"/stream/abc","reason":null}`.

---

### Task 10: Desktop API client (Vitest)

**Files:** `apps/desktop/src/api/types.ts`, `apps/desktop/src/api/client.ts`, `apps/desktop/src/api/client.test.ts`

**Interfaces:**

```ts
export type LibraryKindDto = "movies" | "tv";
export type LibraryDto = { id: string; name: string; kind: LibraryKindDto; path: string };
export function createClient(baseUrl: string): PlixClient
export type PlixClient = {
  listLibraries: () => Promise<LibraryDto[]>;
  createLibrary: (input: { name: string; kind: LibraryKindDto; path: string }) => Promise<LibraryDto>;
  listMovies: () => Promise<MovieDto[]>;
  createPlaybackSession: (input: PlaybackSessionRequest) => Promise<PlaybackSessionResponse>;
};
```

- [ ] **Step 1:** Mock `fetch` returning `[{ id: "1", name: "Films", kind: "movies", path: "C:/M" }]`; assert `listLibraries()[0].name === "Films"`.
- [ ] **Step 2:** Red vitest via `tdd-run --cwd apps/desktop --file src/api/client.test.ts --expect red`
- [ ] **Step 3:** Minimal `fetch`.
- [ ] **Step 4:** Green.
- [ ] **Step 5:** Session client test `mode === "direct_play"` and `url === "/stream/abc"`.

---

### Task 11: Sidecar + FakePlayer + Play UI

**Files:** `apps/desktop/src-tauri/src/sidecar.rs`, `player.rs`, React library + player views

**Interfaces:**

```rust
pub trait MediaPlayer {
    fn load(&mut self, url: &str) -> Result<(), PlayerError>;
    fn pause(&mut self) -> Result<(), PlayerError>;
    fn resume(&mut self) -> Result<(), PlayerError>;
    fn seek_ms(&mut self, position_ms: u64) -> Result<(), PlayerError>;
}
```

- [ ] **Step 1:** Rust unit test `FakePlayer` `load("http://127.0.0.1:32400/stream/abc")` stores that URL.
- [ ] **Step 2:** Red.
- [ ] **Step 3:** Trait + fake; production `MpvPlayer` JSON IPC after Context7/mpv IPC docs — spawn bundled `mpv.exe` with `--input-ipc-server`. If HWND embed fails, dedicated window is OK.
- [ ] **Step 4:** Green fake tests; manual: Play Heat fixture through real server.
- [ ] **Step 5:** React: add folder, scan, grid, play. Query for lists; Zustand only for player chrome. `useEffectEvent` only if installed React has it.

Tauri sidecar: `bundle.externalBin` includes `binaries/media-server`; capability `shell:allow-execute` sidecar true. UI starts sidecar then polls `GET /health`.

---

### Task 12: OpenAPI + future app stubs

**Files:** `packages/api-spec/openapi.yaml`, `apps/mobile/README.md`, `apps/android-tv/README.md`

- [ ] Document every Slice 1 route. Note Slice 5 will add `targetDeviceId`. Note Slice 2 will add pairing.
- [ ] READMEs: Expo Android later; Kotlin Media3 later; do not scaffold those apps now.

## Out of scope

Slices 2–7 work.

---
name: Plix TV Slice 7 Plus
overview: "Slice 7 of 7 — agent-ready epic. Ordered TDD sub-plans: TMDB posters, music libraries, mDNS, Mac desktop, iOS. Split at execution if a sub-todo exceeds one cycle. Hardware encode last/optional."
todos:
  - id: s7-tmdb
    content: "Part A: TDD MetadataProvider + GET /images/:id; fake provider in tests"
    status: pending
  - id: s7-music
    content: "Part B: TDD music parse/scan + artists/albums/tracks API and desktop browse"
    status: pending
  - id: s7-mdns
    content: "Part C: TDD advertised LAN URL (Slice 2); phone/TV picker"
    status: pending
  - id: s7-mac-ios
    content: "Part D: Tauri macOS sidecar binaries; Expo iOS from Slice 3; Context7 per OS"
    status: pending
isProject: false
---

# Plix TV Slice 7 Implementation Plan (Metadata, music, discovery, Mac, iOS)

> **For agentic workers:** Epic. Finish Part A before B, etc. If a part exceeds one cycle, write a child plan and stop. TDD + Context7. Needs [Slice 1](2026-09-19-slice-1-windows-desktop.md). Parts C–D need [Slice 2](2026-09-19-slice-2-lan-pairing.md) / [Slice 3](2026-09-19-slice-3-expo-phone.md).

**Goal:** Posters, music, zero-config discovery, Mac + iOS clients. LAN+PIN remains auth ([Slice 2](2026-09-19-slice-2-lan-pairing.md)).

**Architecture:** `MetadataProvider` trait; music is another `LibraryKind`; mDNS advertises Slice 2 URL; Mac/iOS reuse desktop/mobile apps.

**Tech stack:** TMDB HTTP, SQLite, mdns crate (current docs), Tauri 2 macOS, Expo iOS.

## Sibling plans

- [Slice 1](2026-09-19-slice-1-windows-desktop.md) — scan/DB/`LibraryKind`
- [Slice 2](2026-09-19-slice-2-lan-pairing.md) — LAN URL to advertise
- [Slice 3](2026-09-19-slice-3-expo-phone.md) — iOS fork
- [Slice 4](2026-09-19-slice-4-android-tv.md) — poster UI
- [Slice 5](2026-09-19-slice-5-cast-to-tv.md) — iOS can remote
- [Slice 6](2026-09-19-slice-6-transcode.md) — software HLS already works
- **Slice 7 (this file)**
- [CI/CD](2026-09-19-slice-ci-cd.md) — add `macos-latest` Tauri job and EAS iOS; Play/App Store secrets later

## Global constraints

- Do not rename Slice 1 DTOs. Add fields (`posterUrl`) as optional.
- `LibraryKind` gains `Music` in this slice; exhaustive matches in core/server/desktop **must** be updated with `never`/compiler errors.
- No live TMDB in unit tests.
- Users, remote internet access, intro detection, Live TV: still out.

---

## Locked files

- Create: `crates/media-core/src/metadata.rs`
- Create: `crates/media-core/tests/metadata.rs`
- Create: `crates/media-core/src/filename_music.rs`
- Create: `crates/media-core/tests/filename_music.rs`
- Create: `crates/media-db/migrations/003_metadata_music.sql`
- Create: `crates/media-db/src/music.rs`
- Create: `crates/media-server/src/routes/images.rs`
- Create: `crates/media-server/src/routes/music.rs`
- Create: `crates/media-server/src/mdns.rs`
- Modify: `LibraryKind` in `filename.rs`
- Modify: desktop/mobile/TV list UIs for posters and music
- Create: `apps/desktop/src-tauri` macOS `externalBin` targets
- Modify: `apps/mobile` iOS target

---

## Part A — TMDB / images

```rust
pub struct MetadataMatch {
    pub title: String,
    pub year: Option<u16>,
    pub poster_bytes_url: String, // remote URL from provider
}

pub trait MetadataProvider {
    fn find_movie(&self, title: &str, year: Option<u16>) -> Result<Option<MetadataMatch>, MetadataError>;
}

pub struct FakeMetadataProvider { pub title: String, pub poster_url: String }
```

- [ ] **Step 1:** `FakeMetadataProvider` `find_movie("Heat", Some(1995))` returns poster url `http://example/heat.jpg`.
- [ ] Red `cargo test -p media-core fake_provider_finds_heat`
- [ ] Green.
- [ ] New cycle: `GET /images/:id` after cache write returns `Content-Type: image/jpeg` and body `b"\xff\xd8fake"` (literal bytes stored by a fake downloader).
- [ ] `MovieDto.posterUrl: string | null` optional field. Desktop grid uses it when non-null.
- [ ] Real TMDB adapter last; API key from env; tests still use fake.

---

## Part B — Music

```rust
pub struct ParsedTrack {
    pub artist: String,
    pub album: String,
    pub title: String,
    pub track_number: Option<u16>,
}

pub fn parse_music_file_name(file_name: &str) -> Option<ParsedTrack>
```

- [ ] **Step 1:** `parse_music_file_name("01 - Radiohead - Airbag.mp3")` → artist `Radiohead`, title `Airbag` (pick **one** convention and test that literal; do not tautologically re-split in the test).
- [ ] Red/green.
- [ ] `LibraryKind::Music`; scan upsert `artists` / `albums` / `tracks`.
- [ ] `GET /api/music/artists`, `/albums`, `/tracks`.
- [ ] Desktop list + play via existing `/stream/:id` (audio in mpv).
- [ ] Phone list if time; TV optional.

---

## Part C — mDNS

```rust
pub struct ServiceInfo { pub name: String, pub host: String, pub port: u16 }
pub trait Bonjour { fn advertise(&self, info: &ServiceInfo) -> Result<(), MdnsError>; }
```

- [ ] FakeBonjour records last `ServiceInfo { name: "Plix", host: "192.168.1.5", port: 32400 }`.
- [ ] Red/green.
- [ ] Advertise when Slice 2 `lan_enabled`.
- [ ] Expo/TV: browse services, user still enters PIN (Slice 2). Service type string locked in OpenAPI/README e.g. `_plix._tcp`.

---

## Part D — Mac + iOS

- [ ] Context7 Tauri 2 `externalBin` target triples for macOS; bundle ffprobe/mpv/ffmpeg darwin builds (download script).
- [ ] `cargo test` + `npm test` still pass on Windows; Mac is extra CI later.
- [ ] Expo iOS: enable ios in app config per current Expo docs; reuse Slice 3 `PlixClient`. Playback API from Expo docs for iOS (may differ from Android).
- [ ] Slice 5 command JSON unchanged so iOS can remote TVs.

---

## Optional Part E — hardware encode

- [ ] Extend `decide` / ffmpeg flags only after Slice 6 software HLS is proven. New capability `hwAccel: "nvenc" | "qsv" | "none"`. Separate child plan if this slips.

## Out of scope

Plex users/homes, remote relay, intro detection, DVR, plugins.

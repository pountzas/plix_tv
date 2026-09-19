---
name: Plix TV Slice 6 Transcode
overview: "Slice 6 of 7 — agent-ready TDD plan. decide() DirectPlay|Remux|Transcode|Unavailable; FFmpeg HLS. Session JSON mode transcode. Slice 5 Play.url may be HLS. Hardware encode is Slice 7 optional."
todos:
  - id: s6-decide
    content: "Task 1: TDD table-driven decide() with literal codec/container cases"
    status: pending
  - id: s6-session-modes
    content: "Task 2: Session API returns remux/transcode/unavailable using decide()"
    status: pending
  - id: s6-ffmpeg
    content: "Task 3: Ffmpeg trait + HLS playlist/segment serving + kill on session end"
    status: pending
  - id: s6-clients
    content: "Task 4: Media3 HLS on TV; Expo HLS if SDK supports; Slice 5 uses target capabilities"
    status: pending
isProject: false
---

# Plix TV Slice 6 Implementation Plan (Direct play vs transcode)

> **For agentic workers:** TDD `decide()` before any FFmpeg spawn. Context7 Axum bodies + FFmpeg CLI flags from official docs. After a client can send capabilities ([Slice 3](2026-09-19-slice-3-expo-phone.md) or [Slice 4](2026-09-19-slice-4-android-tv.md)). Prefer after [Slice 5](2026-09-19-slice-5-cast-to-tv.md) so the TV’s capabilities are used when casting.

**Goal:** Files the TV/phone cannot direct-play still play via remux or HLS.

**Architecture:** Pure `decide` in `media-core`. Server spawns bundled `ffmpeg.exe`. Desktop mpv may keep direct play.

**Tech stack:** Slice 1 ffprobe streams, FFmpeg, Media3 HLS, Expo HLS if documented.

## Sibling plans

- [Slice 1](2026-09-19-slice-1-windows-desktop.md) — `ProbeResult`, `/stream`, `third_party/ffmpeg.exe`
- [Slice 2](2026-09-19-slice-2-lan-pairing.md) — auth on new routes
- [Slice 3](2026-09-19-slice-3-expo-phone.md) — phone capabilities
- [Slice 4](2026-09-19-slice-4-android-tv.md) — replace `Unsupported("slice6")`
- [Slice 5](2026-09-19-slice-5-cast-to-tv.md) — pass **TV** capabilities
- **Slice 6 (this file)**
- [Slice 7](2026-09-19-slice-7-metadata-clients.md) — hardware encode optional
- [CI/CD](2026-09-19-slice-ci-cd.md) — ffmpeg/ffprobe ride in the desktop NSIS artifact

## Global constraints

- Extend `PlaybackMode` in Rust and JSON: `"direct_play" | "remux" | "transcode" | "unavailable"`. Keep `direct_play` string.
- Table tests use independent literals (HEVC vs h264-only client → transcode).
- Mock FFmpeg via `Ffmpeg` trait. No `unwrap` in core.
- Software encode only.

---

## Locked files

- Modify: `crates/media-core/src/playback.rs` — replace `decide_direct_play` with `decide`
- Create: `crates/media-core/src/capabilities.rs`
- Create: `crates/media-core/tests/decide.rs`
- Create: `crates/media-server/src/transcode.rs`
- Create: `crates/media-server/src/routes/transcode.rs`
- Create: `crates/media-server/tests/decide_http.rs`
- Create: `crates/media-server/tests/hls.rs`
- Modify: OpenAPI, Slice 3/4 session mappers, Slice 5 Play url

## Locked types

```rust
pub struct ClientCapabilities {
    pub video: Vec<String>,      // "h264", "hevc"
    pub audio: Vec<String>,      // "aac", "ac3"
    pub containers: Vec<String>, // "mp4", "mkv"
    pub max_width: Option<u32>,
    pub hdr: Vec<String>,
}

pub enum PlaybackMode { DirectPlay, Remux, Transcode, Unavailable }

pub fn decide(file: &ProbeResult, caps: &ClientCapabilities, media_id: &str) -> PlaybackPlan
```

JSON capabilities on `PlaybackSessionRequest.clientCapabilities` (added Slice 5; Slice 3/4 must send).

HLS:

- `GET /transcode/:sessionId/master.m3u8`
- `GET /transcode/:sessionId/:segment.ts`

---

### Task 1: `decide()` table

- [ ] **Step 1:**

```rust
#[test]
fn h264_aac_mp4_direct_plays_on_h264_aac_mp4_client() {
    let file = ProbeResult {
        container: "mp4".into(),
        duration_ms: Some(1000),
        video: vec![VideoStream { index: 0, codec: "h264".into(), width: Some(1920), height: Some(1080) }],
        audio: vec![AudioStream { index: 1, codec: "aac".into(), language: None }],
        subtitles: vec![],
    };
    let caps = ClientCapabilities {
        video: vec!["h264".into()],
        audio: vec!["aac".into()],
        containers: vec!["mp4".into()],
        max_width: None,
        hdr: vec![],
    };
    let plan = decide(&file, &caps, "m1");
    assert_eq!(plan.mode, PlaybackMode::DirectPlay);
    assert_eq!(plan.url_path.as_deref(), Some("/stream/m1"));
}
```

- [ ] Red `cargo test -p media-core h264_aac_mp4_direct_plays_on_h264_aac_mp4_client`
- [ ] Minimal: if video/audio/container all in caps → DirectPlay.
- [ ] Green.
- [ ] New cycles (one each):
  - HEVC video, client video only h264 → `Transcode`, url `/transcode/{id}/master.m3u8` (`id` may be session; for unit test use media id placeholder `m1` then server maps session).
  - h264+aac in **mkv**, client containers only `mp4` → `Remux`
  - empty video caps → `Unavailable` reason `no_video_codec`

For Transcode URL, `PlaybackPlan.url_path` may be `None` until session id exists; HTTP layer fills it. Test `mode` only in that cycle.

---

### Task 2: HTTP session uses `decide`

- [ ] Insert probed HEVC file; POST session with `clientCapabilities.video: ["h264"]`; body `mode` is `transcode` and url starts with `/transcode/`.
- [ ] Red/green `cargo test -p media-server session_hevc_becomes_transcode`.
- [ ] Direct play case still returns `/stream/...`.

---

### Task 3: FFmpeg trait + HLS

```rust
pub trait Ffmpeg {
    fn start_hls(&self, input: &Path, out_dir: &Path) -> Result<FfmpegSession, FfmpegError>;
    fn stop(&self, session: FfmpegSession) -> Result<(), FfmpegError>;
}
```

- [ ] FakeFfmpeg writes a literal `master.m3u8` containing `#EXTM3U` into `out_dir`; GET playlist returns that text.
- [ ] Red/green.
- [ ] `DELETE /api/playback/session/:id` calls `stop`.
- [ ] Real ffmpeg command from official docs (stream copy remux vs transcode flags). Integration test optional if `third_party/ffmpeg.exe` exists.

---

### Task 4: Clients

- [ ] Kotlin: `PlaybackDecision.Transcode(url)` → Media3 HLS `MediaItem`. Remove Slice 4 `Unsupported("slice6")` for `transcode`.
- [ ] Expo: if SDK HLS supported, play URL; else show reason.
- [ ] Slice 5: when `targetDeviceId` set, `decide(..., tv_capabilities)` not phone.

## Out of scope

NVENC (7), TMDB, music, changing pairing.

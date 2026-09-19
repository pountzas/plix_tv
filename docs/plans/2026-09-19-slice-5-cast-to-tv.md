---
name: Plix TV Slice 5 Cast
overview: "Slice 5 of 7 — agent-ready TDD plan. Server-mediated phone-to-TV. Extends Slice 1 session + Slice 2 devices + Slice 3/4 clients. Transcode URLs come later in Slice 6."
todos:
  - id: s5-session-target
    content: "Task 1: TDD POST session with targetDeviceId (tv only)"
    status: pending
  - id: s5-bus
    content: "Task 2: TDD in-memory DeviceHub play/pause/seek/stop to fake TV connection"
    status: pending
  - id: s5-tv
    content: "Task 3: TV DeviceEventParser + MediaPlayer from Slice 4 consume hub events"
    status: pending
  - id: s5-phone
    content: "Task 4: Expo Play on TV + now-playing; local play from Slice 3 still works"
    status: pending
isProject: false
---

# Plix TV Slice 5 Implementation Plan (Phone-to-TV)

> **For agentic workers:** TDD protocol in Rust first. After [Slice 3](2026-09-19-slice-3-expo-phone.md) and [Slice 4](2026-09-19-slice-4-android-tv.md). Context7 Axum WebSocket or SSE.

**Goal:** Phone starts playback on a paired TV; phone shows remote controls; TV pulls the stream from the server.

**Architecture:** Phone → sidecar → TV events. TV → `GET /stream/:id`. Not Chromecast.

**Tech stack:** Slice 1 server, `DeviceRecord` from Slice 2, Expo phone, Kotlin TV.

## Sibling plans

- [Slice 1](2026-09-19-slice-1-windows-desktop.md) — session/stream/progress
- [Slice 2](2026-09-19-slice-2-lan-pairing.md) — devices/tokens
- [Slice 3](2026-09-19-slice-3-expo-phone.md) — prerequisite phone
- [Slice 4](2026-09-19-slice-4-android-tv.md) — prerequisite TV + `DeviceEvent`
- **Slice 5 (this file)**
- [Slice 6](2026-09-19-slice-6-transcode.md) — `Play.url` may become HLS
- [Slice 7](2026-09-19-slice-7-metadata-clients.md) — iOS remote later
- [CI/CD](2026-09-19-slice-ci-cd.md) — no new pipeline; phone and TV keep their own release workflows

## Global constraints

- Do not rename Slice 1 `PlaybackSessionRequest` fields; **add** `targetDeviceId: string | null` and `clientCapabilities` object.
- Event `type` strings: `Play` | `Pause` | `Resume` | `Seek` | `Stop` — must match Slice 4 `DeviceEventParser`.
- TDD `DeviceHub` without real sockets first; then one WS/SSE integration test.
- Capabilities ignored here (always direct_play/unavailable). Slice 6 reads them from the **target** device.

---

## Locked files

- Create: `crates/media-core/src/events.rs`
- Create: `crates/media-core/tests/events.rs`
- Create: `crates/media-server/src/hub.rs`
- Create: `crates/media-server/tests/hub.rs`
- Modify: `crates/media-server/src/routes/playback.rs` — targetDeviceId
- Create: `crates/media-server/src/routes/events.rs` — `GET /api/devices/:id/events`
- Modify: `apps/mobile/src/api/types.ts` — optional `targetDeviceId`
- Modify: `apps/mobile/src/screens/PlayerScreen.tsx` — enable Play on TV
- Modify: `apps/android-tv/.../events/` — connect to `/api/devices/:id/events`
- Modify: `packages/api-spec/openapi.yaml`

## Locked event JSON

```json
{ "type": "Play", "sessionId": "s1", "url": "/stream/abc", "startPositionMs": 0 }
{ "type": "Pause" }
{ "type": "Resume" }
{ "type": "Seek", "positionMs": 1500 }
{ "type": "Stop" }
```

```rust
pub enum DeviceEvent {
    Play { session_id: String, url: String, start_position_ms: u64 },
    Pause,
    Resume,
    Seek { position_ms: u64 },
    Stop,
}
```

---

### Task 1: Target device on session

**Modify:** `PlaybackSessionRequest` add `target_device_id: Option<String>`

- [ ] **Step 1:**

```rust
#[tokio::test]
async fn session_rejects_unknown_target_device() {
    // oneshot POST { mediaId: "m1", mediaKind: "movie", targetDeviceId: "missing" }
    // assert status 404
}
```

- [ ] Red `cargo test -p media-server session_rejects_unknown_target_device`
- [ ] Implement lookup `devices`.
- [ ] Green.
- [ ] New tests: targeting `deviceKind: phone` → `400`; targeting `tv` with existing file → `200` `mode: direct_play`.

When `targetDeviceId` is null, behavior remains Slice 1 (desktop/local).

---

### Task 2: DeviceHub

```rust
pub struct DeviceHub { /* map device_id -> mpsc::Sender<DeviceEvent> */ }
impl DeviceHub {
    pub fn connect(&self, device_id: &str) -> mpsc::Receiver<DeviceEvent>
    pub async fn send(&self, device_id: &str, event: DeviceEvent) -> Result<(), HubError>
}
```

- [ ] **Step 1:** Connect `tv1`, `send` Play url `/stream/abc`, receiver gets that event.
- [ ] Red `cargo test -p media-core hub_delivers_play` (hub can live in media-server if cleaner — keep public seam `DeviceHub`).
- [ ] Green.
- [ ] New tests: send to disconnected device → `HubError::NotConnected`; Pause after Play.

Session handler after success: `hub.send(target, Play { url: plan.url_path, ... })`.

---

### Task 3: TV consumes events

- [ ] Kotlin test already parses Play (Slice 4). Add: on `DeviceEvent.Play`, `MediaPlayer.load(absoluteUrl)`.
- [ ] Wire WS/SSE client: first message after connect is optional hello; then events.
- [ ] Context7 for Axum WS vs SSE — pick one, document in OpenAPI, use that on both ends.

---

### Task 4: Phone remote

- [ ] `listDevices()` filter `kind === "tv"`.
- [ ] `createPlaybackSession({ ..., targetDeviceId })`.
- [ ] Enable Slice 3 button.
- [ ] Now-playing: pause/seek call `POST /api/playback/:sessionId/command` `{ "type": "Pause" }` which hub-sends to TV.

```rust
// POST /api/playback/:sessionId/command
```

- [ ] TDD command route Pause → hub Pause.
- [ ] Local play path (no targetDeviceId) still unit-tested in Slice 3 client tests — re-run those.

## Out of scope

FFmpeg (6), desktop as cast target, Google Cast SDK, iOS (7).

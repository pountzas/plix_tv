---
name: Plix TV Slice 2 LAN
overview: "Slice 2 of 7 — agent-ready TDD plan. LAN bind, PIN pairing, device tokens, CORS, tray keep-alive. Requires Slice 1 green. Unlocks Slices 3–4."
todos:
  - id: s2-bind
    content: "Task 1: TDD listen address 127.0.0.1 vs 0.0.0.0 from ServerConfig"
    status: pending
  - id: s2-pairing
    content: "Task 2–4: TDD PIN pairing, devices repo, bearer middleware"
    status: pending
  - id: s2-cors-openapi
    content: "Task 5: CORS + OpenAPI pairing paths"
    status: pending
  - id: s2-tray
    content: "Task 6: Tauri tray keeps sidecar alive when window closes"
    status: pending
isProject: false
---

# Plix TV Slice 2 Implementation Plan (LAN, pairing, tray)

> **For agentic workers:** subagent-driven-development or executing-plans. Personal TDD + Context7. Implement **after [Slice 1](2026-09-19-slice-1-windows-desktop.md)** is green. Do not build Expo/TV/cast/transcode.

**Goal:** A phone or TV on Wi-Fi can call the sidecar only after PIN pairing; closing the desktop window does not kill the server.

**Architecture:** Extend Slice 1 `media-server`. Default bind stays loopback until `lanEnabled`. Tray owns sidecar lifetime.

**Tech stack:** Slice 1 plus tower-http CORS, Tauri 2 tray plugin (current `/tauri-apps/plugins-workspace` docs).

## Sibling plans

- [Slice 1](2026-09-19-slice-1-windows-desktop.md) — prerequisite
- **Slice 2 (this file)**
- [Slice 3](2026-09-19-slice-3-expo-phone.md) — blocked on token + LAN URL
- [Slice 4](2026-09-19-slice-4-android-tv.md) — blocked on token + LAN URL
- [Slice 5](2026-09-19-slice-5-cast-to-tv.md) — uses `DeviceRecord.id` as `targetDeviceId`
- [Slice 6](2026-09-19-slice-6-transcode.md) — same auth on `/transcode`
- [Slice 7](2026-09-19-slice-7-metadata-clients.md) — mDNS advertises this LAN URL
- [CI/CD](2026-09-19-slice-ci-cd.md) — no extra workflow; server ships inside the desktop installer

## Global constraints

- Same TDD iron law and `tdd-run.mjs` as Slice 1. Reuse `LibraryDto` names; do not rename Slice 1 fields.
- Loopback desktop UI may skip bearer; LAN requests require `Authorization: Bearer <token>`.
- `GET /health` remains unauthenticated.
- Context7: Axum middleware, Tauri tray, shell sidecar kill/spawn.

---

## Locked files (new in this slice)

- Create: `crates/media-core/src/pairing.rs` — PIN generate/verify
- Create: `crates/media-core/tests/pairing.rs`
- Create: `crates/media-db/src/devices.rs`
- Create: `crates/media-db/migrations/002_devices.sql`
- Create: `crates/media-server/src/config.rs` — `ServerConfig { bind: String, lan_enabled: bool }`
- Create: `crates/media-server/src/auth.rs` — bearer extractor
- Create: `crates/media-server/src/routes/pairing.rs`
- Create: `crates/media-server/tests/pairing.rs`
- Modify: `crates/media-server/src/app.rs` — layer auth + CORS when lan
- Modify: `apps/desktop/src-tauri/src/sidecar.rs` — do not kill on window close if tray running
- Modify: `packages/api-spec/openapi.yaml`

## Locked types

```rust
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DeviceKind { Phone, Tv, Desktop }

pub struct PairingPin {
    pub pin: String, // exactly 6 digits
    pub expires_at_unix: u64,
}

pub fn new_pairing_pin(now_unix: u64, ttl_secs: u64) -> PairingPin
pub fn pin_matches(expected: &PairingPin, attempt: &str, now_unix: u64) -> Result<(), PairingError>

pub struct DeviceRecord {
    pub id: String,
    pub name: String,
    pub kind: DeviceKind,
    pub token_hash: String,
}

// JSON
// POST /api/pairing/start -> { pin: string, expiresAt: string }
// POST /api/pairing/complete { pin, deviceName, deviceKind: "phone"|"tv"|"desktop" } -> { deviceId, token }
// GET /api/devices -> DeviceDto[]
// DELETE /api/devices/:id
```

`DeviceKind` JSON: `"phone" | "tv" | "desktop"` (Slice 5 filters `kind === "tv"`).

---

### Task 1: Bind address

**Files:** `crates/media-server/src/config.rs`, test in `crates/media-server/tests/api.rs`

**Interfaces:** `ServerConfig::listen_addr(&self) -> SocketAddr`

- [ ] **Step 1:**

```rust
#[test]
fn loopback_when_lan_disabled() {
    let cfg = ServerConfig { bind_host: "127.0.0.1".into(), port: 32400, lan_enabled: false };
    assert_eq!(cfg.listen_addr().to_string(), "127.0.0.1:32400");
}
```

- [ ] **Step 2:** `tdd-run --cmd "cargo test -p media-server loopback_when_lan_disabled -- --nocapture" --expect red`
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Green.
- [ ] **Step 5:** New test `lan_enabled_listens_all` → `0.0.0.0:32400`.

---

### Task 2: PIN matching

**Files:** `crates/media-core/src/pairing.rs`, `crates/media-core/tests/pairing.rs`

- [ ] **Step 1:**

```rust
#[test]
fn accepts_correct_pin_before_expiry() {
    let pin = PairingPin { pin: "123456".into(), expires_at_unix: 1000 };
    assert!(pin_matches(&pin, "123456", 999).is_ok());
}
```

- [ ] **Step 2:** Red `cargo test -p media-core accepts_correct_pin_before_expiry`
- [ ] **Step 3:** Implement equality + expiry check.
- [ ] **Step 4:** Green.
- [ ] **Step 5:** Separate tests: wrong pin; expired at `now >= expires_at_unix`; `new_pairing_pin` length 6 and all digits.

---

### Task 3: Devices repo

**Files:** `002_devices.sql`, `crates/media-db/src/devices.rs`, `crates/media-db/tests/repos.rs`

```rust
pub async fn insert_device(pool: &SqlitePool, rec: &DeviceRecord) -> Result<(), DbError>
pub async fn find_device_by_token_hash(pool: &SqlitePool, token_hash: &str) -> Result<Option<DeviceRecord>, DbError>
pub async fn list_devices(pool: &SqlitePool) -> Result<Vec<DeviceRecord>, DbError>
pub async fn delete_device(pool: &SqlitePool, id: &str) -> Result<(), DbError>
```

- [ ] **Step 1:** Insert phone `"Pixel"` hash `"abc"`, `find_device_by_token_hash("abc").name == "Pixel"`.
- [ ] **Step 2:** Red `cargo test -p media-db insert_and_find_device_by_token_hash`
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Green.

---

### Task 4: HTTP pairing + bearer

**Files:** `crates/media-server/src/routes/pairing.rs`, `auth.rs`, `tests/pairing.rs`

- [ ] **Step 1:** `POST /api/pairing/complete` with wrong pin → `401`. Use oneshot + in-memory pin store.
- [ ] **Step 2:** Red `cargo test -p media-server pairing_complete_rejects_wrong_pin`
- [ ] **Step 3:** Implement start/complete.
- [ ] **Step 4:** Green.
- [ ] **Step 5:** New cycles: complete success returns 32+ char token; `GET /api/movies` without bearer on lan_enabled app → `401`; with bearer → `200`; `GET /health` without bearer → `200`.

Hash tokens with a real SHA-256 of the raw token; store only hash. Return raw token once.

---

### Task 5: CORS + OpenAPI

**Files:** `app.rs`, `packages/api-spec/openapi.yaml`

- [ ] Test: OPTIONS or GET from origin `http://localhost` with bearer succeeds when LAN on (document chosen policy: any origin + bearer).
- [ ] Add pairing/devices paths to OpenAPI for Slices 3–4.

---

### Task 6: Tray keep-alive

**Files:** `apps/desktop/src-tauri/src/lib.rs`, `sidecar.rs`

**Interfaces:** `SidecarManager { child, keep_alive: bool }` — `on_window_close` hides window if `keep_alive`; does not `kill` sidecar.

- [ ] Unit test: `FakeChild` `killed == false` after `handle_close_requested(keep_alive: true)`.
- [ ] Red/green that test.
- [ ] Wire Tauri tray per Context7 (config exception for icons). Desktop settings: LAN toggle + show PIN.

## Out of scope

mDNS (Slice 7), Expo (3), TV (4), WebSocket cast (5), FFmpeg (6).

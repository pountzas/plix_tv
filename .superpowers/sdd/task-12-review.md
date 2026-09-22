# Task 12 Review — OpenAPI + future app stubs

**Date:** 2026-09-20  
**Base:** `5910864692f1e1a5a3d08bdee32566ef9308ad29` (Task 11 tip)  
**Head:** `51d2ef80afe074b38f821c8bc11c16f7b6224301`  
**Branch:** `feat/slice-1-windows-desktop` (not detached)  
**Plan:** `docs/plans/2026-09-19-slice-1-windows-desktop.md` § **Task 12 only** (`OpenAPI + future app stubs`)  
**Gate:** `.superpowers/sdd/verify-gate-task-12.log` → **GATE PASSED** (cargo workspace 21/21; src-tauri check; desktop 8/8 + tsc; api-spec 1/1; tauri SKIPPED — src-tauri unchanged)  
**Claims:** `.superpowers/sdd/task-12-report.md` (report SHA `76d54bc`; tip amended to HEAD)  
**Diff:** `.superpowers/sdd/review-package-task-12.diff`  
**Nested explore:** [`411fb56c-dda7-4888-bd63-d59fb4be2720`](411fb56c-dda7-4888-bd63-d59fb4be2720) (composer-2.5-fast)

Judged **code in the review package** (no `git checkout`). No product-code edits by this reviewer.

---

### Scope vs Task 12 ✅

Plan Task 12 (verbatim acceptance):

> **Files:** `packages/api-spec/openapi.yaml`, `apps/mobile/README.md`, `apps/android-tv/README.md`  
> - Document every Slice 1 route. Note Slice 5 will add `targetDeviceId`. Note Slice 2 will add pairing.  
> - READMEs: Expo Android later; Kotlin Media3 later; do not scaffold those apps now.

| Path | Role |
|------|------|
| `packages/api-spec/openapi.yaml` | Slice 1 routes + DTO schemas + Slice 2/5 notes |
| `packages/api-spec/openapi.contract.test.mjs` | Contract seam (bonus; not listed in plan) |
| `packages/api-spec/package.json` (+ lock) | `npm test` harness |
| `apps/mobile/README.md` | Expo Android placeholder (Slice 3) |
| `apps/android-tv/README.md` | Kotlin Media3 placeholder (Slice 4) |

**Out of Task 12 text:** FakePlayer / `MediaPlayer` / mpv IPC / Tauri sidecar / `externalBin`. Plan § Task 12 does **not** name them (they remain under § Task 11 / locked tree). Prior Task 11 review’s “Task 12 owns FakePlayer” note is **superseded by Task 12 verbatim** — not graded as Task 12 Important.

**No Slices 2–7 scaffolding.** READMEs explicitly defer Expo/Gradle.

---

### Spec Compliance ✅

| Requirement | Verdict |
|-------------|---------|
| Document every Slice 1 Axum route | ✅ `/health`, `GET`+`POST /api/libraries`, `GET /api/movies`, `POST /api/playback/session`, `GET /stream/{id}` — matches `app.rs` |
| Slice 2 pairing note | ✅ `info.description` + mobile/android-tv READMEs |
| Slice 5 `targetDeviceId` note | ✅ description + `PlaybackSessionRequest` schema description |
| Loopback `127.0.0.1` | ✅ servers + description; no LAN routes invented |
| Range on stream | ✅ optional `Range` header; 200 / 206 / 416 / 404 |
| DTO field names vs locked + desktop `types.ts` | ✅ camelCase `libraryId`, `mediaId`, `mediaKind`; modes `direct_play` / `unavailable` |
| READMEs stubs only | ✅ no app scaffold |
| TDD RED→GREEN | ⚠️ report claims `ENOENT` RED then GREEN; gate proves GREEN (api-spec 1/1) |

No invented routes that contradict locked API or bind policy.

---

### Quality ✅

| Check | Result |
|-------|--------|
| OpenAPI 3.x | ✅ `openapi: 3.1.0` |
| Path set = Axum only | ✅ contract asserts exact five paths |
| YAML structure | ✅ components/schemas for shared DTOs |
| Contract test public seam | ✅ node:test + yaml parse; asserts pairing / targetDeviceId / schemas |
| thiserror / anyhow / React | N/A (docs + Node test only) |

---

### Strengths

- Spec path set is a 1:1 mirror of `media-server` `Router` — no premature pairing/transcode/cast paths.
- Forward-looking notes are in both prose and the playback request schema, matching locked-types guidance for Slice 5.
- Stub READMEs correctly point at OpenAPI and separate phone vs TV apps.
- Optional contract package gives a cheap regression seam without touching Axum.

---

### Findings

#### Important (blocks approval)

_None._

#### Minor (nice to have / ledger)

1. **Locked-type schemas `ShowDto` / `SeasonDto` / `EpisodeDto` absent from OpenAPI**  
   - Plan global “Locked types” lists them for `openapi.yaml`; Slice 1 has no HTTP routes for them yet.  
   - Fix (later): add schemas as unused components, or document “TV DTOs land with catalog routes.”

2. **TDD RED evidence not in review package**  
   - Same class as Tasks 8–11: report claims `status: fail` (ENOENT), gate proves green only.

3. **Contract test is shallow on methods/headers**  
   - Asserts path keys + a few schemas; does not assert `POST` on libraries/session or `Range`/`206` presence. Sufficient for Task 12; tighten if OpenAPI drift becomes a risk.

4. **FakePlayer / mpv / sidecar still missing (Slice ledger, not Task 12 Important)**  
   - Deferred from Task 11; plan Task 12 text does not require them. Still required for end-to-end Slice 1 play per locked tree / Task 11.  
   - Files still absent: `apps/desktop/src-tauri/src/sidecar.rs`, `player.rs`.

#### Nit

1. `components.responses.InternalError` has description only (no schema body) — fine for Slice 1 stubs.
2. Git table still lists Task 12 tip as `76d54bc`; HEAD is amended `51d2ef8` (progress already notes this).

---

### Remaining Slice 1 ledger

Carry-forward (unchanged by this task):

| Item | Severity for Slice close-out |
|------|------------------------------|
| Scan does not write `media_files` (Play/stream needs rows) | Slice gap |
| Range handler buffers body in RAM (`stream.rs`) | Slice gap / perf |
| Blocking `Path::is_file` in playback handler | Minor/async hygiene |
| Unused `anyhow` (prior ledger) | Nit / cleanup |
| FakePlayer + mpv IPC + sidecar spawn/`externalBin` + wire `onPlay` | Slice gap (Task 11 deferred; **out of Task 12 acceptance**) |

---

**Verification gate:** GATE PASSED.

**Verdict:** **Approved**

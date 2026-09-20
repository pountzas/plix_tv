# Task 3 Review — Probe JSON mapping

**Reviewer:** task-scoped gate (read-only)  
**Diff:** `95e438f` → `392b7bae9715fc0260db6e7038fb62f59ed267d4`  
**Spec:** `docs/plans/2026-09-19-slice-1-windows-desktop.md` (Task 3)

**Spec verdict: Compliant.** Task 3 deliverables match the slice plan for ffprobe JSON mapping and `FakeProbe`; scope stays inside `media-core` with no scanner, SQLite, or ffprobe process spawn.

### Spec Compliance ✅ + ⚠️

| Requirement | Status |
|-------------|--------|
| `crates/media-core/src/probe.rs` — locked `Probe`, `ProbeResult`, stream structs, `probe_result_from_ffprobe_json` | ✅ Signatures and fields match plan (lines 255–272) |
| `crates/media-core/tests/probe.rs` — integration tests at public seam | ✅ |
| `lib.rs`: `pub mod probe` + re-exports | ✅ |
| Test `probe_result_from_ffprobe_json_reads_h264_aac` with **literal** ffprobe-like JSON; codecs `h264` / `aac` | ✅ |
| Parse `streams[].codec_type` / `codec_name` (Step 3); no container/duration requirement in this step | ✅ Maps types to `video` / `audio` / `subtitle` vecs; `container` / `duration_ms` stubbed |
| `FakeProbe` implementing `Probe`; no ffprobe spawn | ✅ Returns cloned canned `ProbeResult`; no `Command` / process usage |
| `thiserror` in `media-core` | ✅ `ProbeError` + `InvalidJson` |
| No `unwrap` in library crate | ✅ `src/` clean; tests use `.expect` only |
| TDD cycles per plan | ⚠️ Red/green evidence in `.superpowers/sdd/task-3-report.md` only (not in diff); aligns with Steps 1–5 |
| Scope: no SQLite / `scan_library` | ✅ Diff touches `Cargo.lock`, `media-core` only |

⚠️ **Notes (non-blocking):**

- Deserialization also requires `streams[].index` (needed for locked stream structs); test JSON includes it—consistent with real ffprobe output, slightly beyond the “codec_type / codec_name only” wording.
- Subtitle stream branch exists but is untested; acceptable for Step 3’s h264/aac focus.

### Strengths

- **Minimal, focused diff:** Only probe module, deps (`serde`, `serde_json`, `thiserror`), and tests—no Task 4+ leakage.
- **Public seam tests:** JSON test calls `probe_result_from_ffprobe_json`; `FakeProbe` test exercises `Probe::probe` with an arbitrary path.
- **Error handling:** JSON failures map to `ProbeError::InvalidJson` via `?`; no panics in library code.
- **Scanner-ready fake:** `FakeProbe::new` clones a full `ProbeResult`, suitable for Task 6 without I/O.
- **Separate TDD cycle for fake:** Second test (`fake_probe_returns_canned_probe_result`) matches plan Step 5 after JSON green.

### Issues (Critical / Important / Minor)

**Critical:** None.

**Important:** None.

**Minor:**

1. **JSON test coverage:** No case for malformed JSON or missing `streams`; error path is implemented but unverified by tests (optional hardening before scanner integration).
2. **Assertions:** `probe_result_from_ffprobe_json_reads_h264_aac` does not assert stream `index` values (0 / 1) though the parser preserves them.
3. **TDD artifacts:** Cycle A/B red logs live only in the task report; gate confirms green state at HEAD `392b7bae`.

### Assessment

Implementation satisfies Task 3: ffprobe-like JSON yields h264 video and aac audio codecs, types and trait match the locked contract, `FakeProbe` satisfies the scanner mock boundary, and global library constraints (`thiserror`, no `unwrap` in `src/`) hold.

**Verification gate:** **GATE PASSED** (`.superpowers/sdd/verify-gate-task-3.log`) — HEAD `392b7bae`, BASE `95e438f`; `cargo test --workspace`, targeted `media-core` probe tests, `cargo check` src-tauri, desktop `tsc` + `npm test`; Tauri dev smoke **skipped** (desktop unchanged vs BASE, per explore note). Log encoding is UTF-16; tail read confirms pass.

**Task quality:** **Approved**

# Task 3 — Probe JSON mapping

## Cycle A: `probe_result_from_ffprobe_json_reads_h264_aac`

**RED** (`tdd-run.mjs --expect red`): `status: fail`, `exitCode: 101` — empty stub `video`/`audio` vs expected h264/aac.

**GREEN** (`--expect green`): `status: pass`, `exitCode: 0` — parse `streams[].codec_type` / `codec_name` via `serde_json`.

## Cycle B: `fake_probe_returns_canned_probe_result`

**RED**: `status: fail`, `exitCode: 101` — `FakeProbe` returned empty `ProbeResult`.

**GREEN**: `status: pass`, `exitCode: 0` — `FakeProbe` clones canned `ProbeResult` for any path.

## Full suite

`cargo test -p media-core` — 7/7 pass (5 filename + 2 probe).

## Commit

- **SHA:** `392b7bae9715fc0260db6e7038fb62f59ed267d4`
- Not pushed.

## Explore

- Nested explore (composer-2.5-fast): [d1e64063-af68-4f67-8cc5-d848a4dc2695](d1e64063-af68-4f67-8cc5-d848a4dc2695)

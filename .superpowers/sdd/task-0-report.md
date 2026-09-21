# Task 0 Report — Workspace + Context7 pin

**Date:** 2026-09-19  
**Status:** DONE_WITH_CONCERNS  
**Branch (observed, not switched):** `feat/slice-1-windows-desktop`  
**Commit:** none (user did not request)

## Nested agents

| Role | Type | Model | Agent ID |
|------|------|-------|----------|
| Pre-implement explore | `explore` | `composer-2.5-fast` | `a1877c18-4a2b-4702-887d-f4d6a4febaf0` |
| Post-install docs | `docs-researcher` | `composer-2.5-fast` | `be2f11d5-705c-45b2-aade-f7a10af22148` |

Explore confirmed greenfield repo + toolchain. Docs-researcher confirmed non-interactive `tauri init`, `externalBin` / capability shell sidecar stubs, and React 19.2+ `Activity` availability (unused in Task 0).

## Installed versions (after npm/cargo)

| Package | Resolved |
|---------|----------|
| react / react-dom | **19.3.0** (range `^19.2.8`) |
| vite | 8.3.0 |
| vitest | 5.0.1 |
| @tauri-apps/api | 2.11.1 |
| @tauri-apps/cli | 2.11.4 |
| @tauri-apps/plugin-shell | 2.3.6 |
| tauri (Rust, src-tauri) | 2.11.5 |
| cargo / rustc | 1.96.0 |
| host triple | `x86_64-pc-windows-msvc` |
| node / npm | v22.20.0 / 11.17.0 |

Context7 pin applied: virtual Cargo workspace (`resolver = "2"`, edition 2021); Tauri 2 `bundle.externalBin: ["binaries/media-server"]`; shell capability stubs; Vite + Vitest placeholder; no `React.FC`; no `Activity` usage; no domain logic.

## Files changed / created

### Workspace / Rust
- `Cargo.toml` — virtual workspace; members `crates/media-*`; **exclude** `apps/desktop/src-tauri`
- `crates/media-core/Cargo.toml`, `crates/media-core/src/lib.rs`
- `crates/media-db/Cargo.toml`, `crates/media-db/src/lib.rs`
- `crates/media-server/Cargo.toml`, `crates/media-server/src/lib.rs`, `crates/media-server/src/main.rs` (`fn main() {}`)
- `Cargo.lock` (root workspace, generated)

### Desktop (Vite + React + Tauri)
- `apps/desktop/` — Vite `react-ts` scaffold + deps
- `apps/desktop/package.json` — scripts `test`, `tauri`; deps Query/Zustand/Tauri/Vitest
- `apps/desktop/vite.config.ts` — Vitest `jsdom` + globals
- `apps/desktop/src/placeholder.test.ts`
- `apps/desktop/src-tauri/` — Tauri 2 init
- `apps/desktop/src-tauri/tauri.conf.json` — identifier `com.plixtv.desktop`, `externalBin`
- `apps/desktop/src-tauri/capabilities/default.json` — shell sidecar allow stubs
- `apps/desktop/src-tauri/Cargo.toml` — `tauri-plugin-shell`
- `apps/desktop/src-tauri/src/lib.rs` — registers shell plugin
- `apps/desktop/src-tauri/binaries/.gitkeep`, `binaries/README.md`
- Local-only (gitignored): `binaries/media-server-x86_64-pc-windows-msvc.exe` empty placeholder for bundler path check
- `apps/desktop/src-tauri/Cargo.lock`, `target/` (build artifacts)

### Repo hygiene
- `.gitignore` — Rust/Node/Tauri/third_party bins
- `third_party/README.md` — documents `ffprobe.exe`, `mpv.exe`, optional `ffmpeg.exe`

### Explicitly not created (later tasks)
- No `parse_media_file_name`, Probe, scan, SQLite migrations (`001_init.sql`), Axum routes, API client, UI playback, LAN/pairing

## Verification

### `cargo test --workspace` (repo root)

```
Finished `test` profile [unoptimized + debuginfo] target(s) in 0.02s
… media-core / media-db / media-server unit + doc tests: 0 passed each
exit: 0
```

### `npm test` (`apps/desktop`)

```
> vitest run
Test Files  1 passed (1)
Tests  1 passed (1)
Duration  ~2.08s
exit: 0
```

### `npx --no-install tsc -b` (`apps/desktop`)

```
exit: 0 (no emit errors)
```

### Extra: `cargo check` in `apps/desktop/src-tauri`

Succeeded after workspace `exclude` + empty host-triple sidecar placeholder.

## Concerns

1. **Sidecar placeholder required:** Declaring `bundle.externalBin` causes Tauri’s build script to require `binaries/media-server-<triple>.exe` on disk. Task 0 uses a **zero-byte gitignored** placeholder so `cargo check` works; real binary wiring is later.
2. **React 19.3.0:** npm resolved newer than pin’s 19.2.x example; still ≥ 19.2 so `Activity` would be available — unused in Task 0.
3. **Workspace exclude:** Pin said `src-tauri` is not a member; Cargo requires `workspace.exclude` (or nested `[workspace]`) so the nested Tauri crate can build independently.
4. **No commit / no push** per instructions.

## Acceptance checklist

- [x] Virtual Cargo workspace + empty crates
- [x] Tauri 2 + Vite React TS under `apps/desktop`
- [x] Placeholder Vitest so `npm test` passes
- [x] `.gitignore` for Rust + Node + Tauri
- [x] `third_party/README.md` for ffprobe/mpv
- [x] `cargo test --workspace` OK
- [x] `npm test` OK
- [x] No domain logic / no LAN samples
- [x] Nested explore (+ docs-researcher after install)

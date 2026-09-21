# Context7 pin — Plix TV Slice 1 Task 0

**Date:** 2026-09-19  
**Fetched for:** workspace scaffold only (no domain logic). Re-fetch Context7 before Tasks 7+ if crate/npm versions drift.

## Context7 library IDs used

| Topic | Library ID |
|--------|------------|
| Tauri 2 config, sidecars, capabilities | `/tauri-apps/tauri-docs` (v2 branch) |
| Cargo workspaces, resolver, editions | `/websites/doc_rust-lang_cargo` |
| Vite CLI / config | `/vitejs/vite`, `/websites/vite_dev` |
| Vitest + Vite integration | `/vitest-dev/vitest` |
| React stable APIs, `Activity` | `/websites/react_dev`, `/reactjs/react.dev`, `/react/react` (v19.2.7 in index) |
| Axum (version note only) | `/tokio-rs/axum` |

**Official URLs (primary):**

- Sidecar: https://v2.tauri.app/develop/sidecar/
- Tauri config: https://v2.tauri.app/reference/config/
- Cargo workspaces: https://doc.rust-lang.org/cargo/reference/workspaces.html
- Vite guide: https://vite.dev/guide/
- Vitest guide: https://vitest.dev/guide/
- React `Activity`: https://react.dev/reference/react/Activity

---

## Tauri 2 — `bundle.externalBin` / sidecar (pin for Task 0 config)

**Doc baseline:** Tauri **v2** (`tauri.conf.json` uses top-level `productName`, `version`, `identifier`, `build`, `app`, `bundle`).

1. **`bundle.externalBin`** — array of **strings**. Each path is **relative to `src-tauri/`** (e.g. `apps/desktop/src-tauri/` in this repo), **not** the monorepo root.

   ```json
   {
     "bundle": {
       "externalBin": ["binaries/media-server"]
     }
   }
   ```

2. **On-disk binary naming (bundler requirement):** place the built artifact at  
   `src-tauri/binaries/<basename>-<target-triple>`  
   On Windows add **`.exe`**. Example: `binaries/media-server-x86_64-pc-windows-msvc.exe`.  
   Host triple: `rustc --print host-tuple` (Rust **1.84+**); older: parse `host:` from `rustc -vV`.

3. **Runtime API:** use **`@tauri-apps/plugin-shell`**, not v1 process APIs. JS sidecar spawn uses the **same string as config** (no triple suffix in the API call), e.g. `Command.sidecar('binaries/media-server')`.

4. **Capabilities:** grant shell execute/spawn in `src-tauri/capabilities/*.json`, e.g. `shell:allow-execute` with `"name": "binaries/media-server"`, `"sidecar": true`, and `"args": true` if needed. v2 uses **capabilities**, not v1 allowlists.

5. **Install layout (bundler):** Windows NSIS copies sidecars next to the main `.exe` with the **target triple stripped** from the filename; resolve via `current_exe().parent()`. Linux packages install under `/usr/bin` with suffix stripped.

6. **Task 0 scope:** Task 0 may declare `externalBin` and folder layout **stub only**; wiring `media-server.exe` build + spawn is later. Do **not** document or sample **LAN** bind addresses—server listen address for later tasks is **`127.0.0.1` only**.

---

## Cargo workspace skeleton (virtual root)

**Pattern:** **Virtual workspace** at repo root—**no `[package]`** on root. **`apps/desktop/src-tauri`** is **not** a workspace member (Tauri crate stays nested under the Vite app).

```toml
# Cargo.toml (repo root)
[workspace]
resolver = "2"   # use "3" if all members use edition = "2024" (Rust 1.84+ MSRV for 2024)
members = [
  "crates/media-core",
  "crates/media-db",
  "crates/media-server",
]

[workspace.package]
version = "0.1.0"
edition = "2021"   # or "2024" with resolver = "3" per current Cargo book
# rust-version = "..."  # set after toolchain pin

[workspace.dependencies]
# shared deps added in later tasks — keep empty for Task 0 if possible

[profile.release]
# optional; omit or minimal for Task 0
```

**Per-member minimal crate (repeat for each `crates/*`):**

```toml
[package]
name = "media-core"   # or media-db, media-server
version.workspace = true
edition.workspace = true

[lib]
path = "src/lib.rs"
# media-server only, for Task 0 empty main if desired:
# [[bin]] name = "media-server" path = "src/main.rs"
```

```rust
// src/lib.rs — empty public surface OK for Task 0
pub fn workspace_smoke() {}
```

```rust
// crates/media-server/src/main.rs — optional stub for `cargo test --workspace`
fn main() {}
```

**Cargo book rules (pin):**

| Layout | Root `[package]` | `resolver` |
|--------|------------------|------------|
| Virtual | Absent | **Must** set `"2"` or `"3"` explicitly |
| Real root package | Present in same file | Inferred from root `edition` if omitted |
| `edition = "2021"` | — | **`resolver = "2"`** (default pairing) |
| `edition = "2024"` | — | **`resolver = "3"`** |

**Task 0 verify:** `cargo test --workspace` passes with empty libs (and empty `main` if present). **Do not** add Axum, SQLx, Tokio, or domain deps in Task 0 unless required for that empty compile—plan stack is **Axum 0.8.x** when added in later tasks (see below).

---

## `apps/desktop` — Vite + React + TypeScript + Vitest

**Order:** scaffold Vite first, then add Tauri 2 to the same directory.

### 1) Vite React TS

```powershell
cd "E:\c backup 4 10 25\code\12. win-mac apps\plix_tv"
npm create vite@latest apps/desktop -- --template react-ts
cd apps/desktop
npm install
```

Alternatives: `pnpm create vite apps/desktop --template react-ts`, `yarn create vite apps/desktop --template react-ts`.

### 2) Tauri 2 (on existing Vite app)

Follow current Tauri v2 guide: from `apps/desktop`, use **`npm create tauri-app@latest`** only if creating fresh; for existing Vite tree use **`npm install --save-dev @tauri-apps/cli@latest`** then **`npm run tauri init`** (accept defaults aligned with Vite `dev`/`build` scripts). Pin **`@tauri-apps/api`** and plugins per CLI output. Context7: `/tauri-apps/tauri-docs` — “Integrate into existing project” / configuration files.

### 3) Planned frontend deps (install in Task 0; no feature usage yet)

After scaffold, add current stable versions (re-check npm on install day):

```powershell
npm install @tanstack/react-query zustand
npm install -D vitest jsdom @testing-library/react @testing-library/jest-dom
```

### 4) Vitest — placeholder test that passes

`vite.config.ts`:

```ts
/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
  },
})
```

`package.json` script: `"test": "vitest run"`.

`src/placeholder.test.ts`:

```ts
import { describe, it, expect } from 'vitest'

describe('workspace placeholder', () => {
  it('passes', () => {
    expect(true).toBe(true)
  })
})
```

Optional `tsconfig`: include `"types": ["vite/client", "vitest/globals"]` if using globals.

**Vitest docs note:** current Vitest expects recent **Vite** and **Node** (check Vitest guide at install—e.g. Vite ≥ 6.4, Node ≥ 22.12 per recent docs). Adjust only if `npm install` resolves newer constraints.

**Task 0 verify:** `npm run test` exits 0. **`npm run build`** should succeed once Tauri + Vite configs are consistent.

---

## React API notes (match installed `react` version)

- **Stable channel:** npm `latest` for `react` / `react-dom`. Context7 index cites **19.2.x** as current stable line (e.g. **19.2.7** in `/react/react`).
- **`Activity`:** exported from **`react`** only in **React 19.2+**. Modes: `"visible"` | `"hidden"` (preserves state vs unmount). **Do not** use in Task 0 UI unless `package.json` pins **≥ 19.2**; otherwise omit.
- **`React.FC`:** **Do not** recommend or use. Prefer plain functions with explicit props types (`function Component(props: Props) { ... }`).
- **Other 19.x APIs** (for later tasks): `useActionState` (not legacy `useFormState`), `use()` for promises/context where appropriate—confirm against installed version via `/reactjs/react.dev`.

---

## Axum (later tasks — do not implement in Task 0)

**`/tokio-rs/axum`:** **0.8.x** is the **released** line on crates.io; **`main` is breaking toward 0.9**. Plan targets **Axum 0.8.x** at first `cargo add` unless the user explicitly moves to 0.9 pre-release. MSRV **1.80** per Axum README.

---

## Task 0 implementer MUST NOT add

- Pairing, LAN discovery, or non-loopback server bind samples
- Transcode, ffmpeg pipeline logic, or Slice 6 playback decisions
- TMDB / metadata clients (Slice 7)
- Music libraries or non–movie/TV domain
- Domain logic: **`parse_media_file_name`**, **`Probe`**, **`scan_library`**, SQLite repos, Axum routes, stream/Range, OpenAPI, mpv player, sidecar spawn implementation
- README plan edits or commits (unless user asks)

**Allowed in Task 0:** manifests, empty crates, Vite/Tauri/Vitest scaffold, stub `externalBin` paths, capabilities shell entries **as config stubs**, SQL migration **files only** if plan lists them as schema stubs without repo logic—prefer **no migrations** until Task 3+ unless the slice plan explicitly requires empty `001_init.sql` in Task 0 (Slice 1 plan lists migration in tree but Task 0 description says workspace + pin only; **defer migrations** to scan/DB tasks unless implementer plan says otherwise).

---

## Version re-check command (implementer, after install)

```powershell
cargo --version
rustc --print host-tuple
cd apps/desktop && npm ls react react-dom vite vitest @tauri-apps/api
```

Re-query Context7 with the same library IDs if major versions differ from this pin.

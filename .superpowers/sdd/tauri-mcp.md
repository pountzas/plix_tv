# Tauri MCP catalog (Plix TV)

**Catalog date:** 2026-09-19  
**Desktop app:** `apps/desktop` (Tauri 2)  
**Upstream:** [dirvine/tauri-mcp](https://github.com/dirvine/tauri-mcp) — binary `tauri-mcp` **0.1.4** at `C:\Users\nik\.cargo\bin\tauri-mcp.exe`

## Cursor dynamic catalog (this workspace)

| Check | Result |
|-------|--------|
| `GetDynamicTools` pattern `tauri` | **0 matches** — no Tauri MCP namespace loaded for Plix TV |
| `GetDynamicTools` pattern `sidecar` | **0 matches** (MCP does not expose sidecar-specific tools) |
| Plix repo MCP wiring | **None** — no `.cursor/mcp.json`, no `tauri-mcp.toml` |
| Global `C:\Users\nik\.cursor\mcp.json` | **No** `tauri-mcp` entry |
| Plix project MCP cache | No `*tauri*` folder under `...\plix-tv\mcps\` |

**When wired**, Cursor typically exposes a namespace like `project-0-<workspace-slug>-tauri-mcp` (MCP server key `tauri-mcp`). Re-run `GetDynamicTools` with `pattern: "tauri"` after enabling project config.

**Reference install (other project):** `C:\Users\nik\accessibility-keyboard\.cursor\mcp.json` + root `tauri-mcp.toml`; historical namespace `project-0-accessibility-keyboard-tauri-mcp`.

### Closest matches (not Tauri MCP)

| Namespace | Use for Plix |
|-----------|----------------|
| `plugin-context7-plugin-context7` | Tauri **v2 docs** (`resolve-library-id` → `/tauri-apps/tauri-docs`, `query-docs`) |
| `cursor-ide-browser` | Web UI in a browser tab — **not** the Tauri webview |
| `user-expo` | Mobile slice only |
| `user-unreal` | Unrelated — ignore for desktop |

Plix **app** sidecar (`media-server` in `apps/desktop/src-tauri/tauri.conf.json`) is normal Tauri 2 `externalBin` — **not** controlled by Tauri MCP.

---

## Enable Tauri MCP for Plix (prerequisite for `CallDynamicTool`)

Do **not** commit unless SDD explicitly asks. Minimal pattern (mirror accessibility-keyboard):

1. Create `plix_tv/.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "tauri-mcp": {
      "command": "tauri-mcp",
      "args": ["--config", "tauri-mcp.toml", "serve"]
    }
  }
}
```

2. Create repo-root `tauri-mcp.toml` (start conservative; enable `auto_discover` only when trusted):

```toml
auto_discover = false
session_management = true
event_streaming = false
performance_profiling = false
network_interception = false
```

3. Reload Cursor MCP / reopen workspace; confirm namespace via `GetDynamicTools` `{ "pattern": "tauri" }`.

Optional env: `TAURI_MCP_LOG_LEVEL=info` (see upstream manifest).

---

## Tools (namespace `tauri-mcp` when loaded)

All tools below require a **`process_id`** returned from `launch_app` unless noted. Schemas from vendored manifest `tauri-mcp` 0.1.4.

### Smoke / lifecycle

| Tool | When to use | Required args |
|------|-------------|---------------|
| `launch_app` | Start a **built** Tauri binary for headless/agent smoke | `app_path`; optional `args[]` |
| `stop_app` | Tear down after smoke | `process_id` |
| `get_app_logs` | Assert startup errors, Rust `println!`, webview console routed to process | `process_id`; optional `lines` |
| `take_screenshot` | Visual smoke / regression evidence | `process_id`; optional `output_path` |
| `get_window_info` | Window opens, size/state sane | `process_id` |
| `monitor_resources` | Leak / runaway CPU-memory checks | `process_id` |

### Webview / DevTools

| Tool | When to use | Required args |
|------|-------------|---------------|
| `execute_js` | Probe DOM/state without full E2E framework | `process_id`, `javascript_code` |
| `get_devtools_info` | Attach debugging / CDP-style workflows | `process_id` |

### Input simulation

| Tool | When to use | Required args |
|------|-------------|---------------|
| `send_keyboard_input` | Shortcuts, focus navigation smoke | `process_id`, `keys` |
| `send_mouse_click` | Click-through smoke | `process_id`, `x`, `y`; optional `button` |

### IPC (Rust commands — not shell sidecars)

| Tool | When to use | Required args |
|------|-------------|---------------|
| `list_ipc_handlers` | Discover registered `#[tauri::command]` names | `process_id` |
| `call_ipc_command` | Invoke IPC from agent (e.g. future Plix commands) | `process_id`, `command_name`; optional `args` object |

**Sidecar note:** Spawning `binaries/media-server` remains app code + Tauri shell plugin + capabilities. Use IPC only if the app exposes commands that wrap sidecar lifecycle.

---

## How Task 0 gate / Task 10 implementer should invoke

1. **Discover namespace** (once MCP is wired):

```text
GetDynamicTools { "pattern": "tauri" }
GetDynamicTools { "namespace": "<resolved-namespace-id>" }
```

2. **Do not** call `mcp_auth` for `tauri-mcp` (stdio binary; no auth in reference config). If status is `needsAuth` or `error`, fix `.cursor/mcp.json` / PATH / reload — do not spam auth.

3. **Smoke flow** (after `npm run tauri build` or `cargo build` in `apps/desktop/src-tauri`):

```text
CallDynamicTool {
  "namespace": "<tauri-namespace>",
  "toolName": "launch_app",
  "arguments": {
    "app_path": "<path-to-debug-or-release-exe>",
    "args": []
  }
}
```

4. Chain: `get_app_logs` → `get_window_info` → optional `execute_js` / `take_screenshot` → `stop_app`.

5. **Dev loop:** Prefer **`npm run tauri dev`** (Vite HMR + Tauri CLI) for human dev and for verify-gate agents already running dev. Tauri MCP **`launch_app`** targets a **compiled app path**, not the dev watcher.

6. **CLI fallback** (no Cursor namespace): `tauri-mcp tool <name> ...` per `tauri-mcp --help` — use only if MCP server cannot be loaded.

### Plix paths (hints)

| Artifact | Typical path |
|----------|----------------|
| Tauri crate | `apps/desktop/src-tauri/` |
| Dev command | `cd apps/desktop && npm run tauri dev` |
| Release binary (Windows) | under `apps/desktop/src-tauri/target/release/` (name from `tauri.conf.json` / crate) |

---

## Replace `npm run tauri dev`?

| Concern | Tauri MCP | `npm run tauri dev` |
|---------|-----------|---------------------|
| Vite HMR / dev server | No | Yes |
| Compiles Rust on change | No (launches existing binary) | Yes |
| Agent screenshots / logs / IPC probes | Yes | Manual |
| Sidecar binary staging | No (app responsibility) | Same |

**Verdict:** **Supplement only** — use MCP for automated smoke, logs, webview probes, and IPC checks after a build; keep **`tauri dev`** as the primary dev/smoke-with-HMR path unless SDD defines a build-then-`launch_app` gate.

---

## Explore / evidence

- Nested explore agent: [Tauri MCP config search](b79ef70a-f796-4ca0-9688-30557fdda488)
- Tool list verified: `tauri-mcp --help` (2026-09-19) + `C:\Users\nik\accessibility-keyboard\.cursor\tauri-mcp\manifest.json`

---

## wired on 2026-09-19

Project MCP stdio wiring added (not committed per SDD):

| File | Path |
|------|------|
| Cursor MCP config | `E:\c backup 4 10 25\code\12. win-mac apps\plix_tv\.cursor\mcp.json` |
| Tauri MCP server config | `E:\c backup 4 10 25\code\12. win-mac apps\plix_tv\tauri-mcp.toml` |

- Command: `C:\Users\nik\.cargo\bin\tauri-mcp.exe` with args `--config tauri-mcp.toml serve`.
- Desktop app hint: `apps/desktop` / bundle id `com.plixtv.desktop` (from `apps/desktop/src-tauri/tauri.conf.json`); no secrets in TOML.
- Reload Cursor MCP or start a new agent session, then `GetDynamicTools { "pattern": "tauri" }`.
- Nested explore for wiring task: [e62253db-63c5-4c68-8ecc-89936f38d7e4](e62253db-63c5-4c68-8ecc-89936f38d7e4).

### GetDynamicTools retry (2026-09-19, post–MCP reload)

| Pattern | Matches |
|---------|---------|
| `tauri` | **0** |
| `tauri-mcp` | **0** |
| `project-` | **0** |

No Tauri namespace loaded; `CallDynamicTool` for tauri-mcp tools **not callable**. Wiring files may exist — reload MCP / reopen workspace if expected.

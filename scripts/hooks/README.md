# Git hooks

Tracked hooks live in [`.githooks/pre-commit`](../../.githooks/pre-commit). The shared runner is [`run-pre-commit.mjs`](run-pre-commit.mjs) (shell wrapper: [`run-pre-commit.sh`](run-pre-commit.sh)).

## Enable locally

From the repository root:

```powershell
./scripts/hooks/install-git-hooks.ps1
```

On Linux or macOS (or any shell), the same effect:

```bash
git config core.hooksPath .githooks
```

That sets `core.hooksPath` to `.githooks` for **this clone only** (not `--global`).

## Rust pre-commit (#219)

When you stage `*.rs` files:

| Staged paths | Hook runs |
| --- | --- |
| Under `crates/` or `*.rs` at repo root | `cargo fmt --check` and `cargo clippy --locked --all-targets -- -D warnings` at the workspace root |
| Under `apps/desktop/src-tauri/` | The same commands in `apps/desktop/src-tauri/` |

Staging Rust in one root does **not** run Clippy in the other.

### Windows vs Linux

Desktop Tauri includes Windows-only code (`player_embed.rs`, `player_mpv.rs`). On **Windows**, the hook runs desktop fmt and Clippy. On **Linux and macOS**, it still runs **rustfmt** for staged desktop `*.rs`, prints a skip message for desktop Clippy, and exits 0. Run desktop Clippy on a Windows checkout (or manually: `cd apps/desktop/src-tauri && cargo clippy --locked --all-targets -- -D warnings`) before pushing desktop Rust changes.

## Later ESLint hooks (#222)

App-level `simple-git-hooks` / `husky` can call `scripts/hooks/run-pre-commit.sh` so one tracked entry runs Rust and ESLint checks without a root npm workspace.
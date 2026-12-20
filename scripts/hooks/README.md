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

## ESLint pre-commit (#222)

When you stage `*.{ts,tsx}` under `apps/desktop` or `apps/mobile`, the shared runner runs that app's local ESLint with `--max-warnings 0` and `--no-warn-ignored` on **those staged files only** (`node node_modules/eslint/bin/eslint.js`, so the hook does not depend on `npx` on `PATH`). Full-tree `npm run lint` uses `--max-warnings 0` in each app's `package.json`.

Enable the tracked hook with `install-git-hooks.ps1` (or `git config core.hooksPath .githooks`). There is no root npm workspace; do not rely on per-app `simple-git-hooks` installs when `core.hooksPath` is set.
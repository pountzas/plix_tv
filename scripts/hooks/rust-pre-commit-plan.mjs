/**
 * Decide which Rust fmt/clippy steps the pre-commit hook should run from staged paths.
 * Shared runner entry: scripts/hooks/run-pre-commit.mjs (#222 can extend the same hook).
 */

/** @param {string} path */
function normPosix(path) {
  return path.replaceAll('\\', '/').trim();
}

/** @param {string} path */
export function isWorkspaceRustStaged(path) {
  const p = normPosix(path);
  if (!p.endsWith('.rs')) {
    return false;
  }
  if (p.startsWith('apps/desktop/src-tauri/')) {
    return false;
  }
  if (p.startsWith('crates/')) {
    return true;
  }
  return !p.includes('/');
}

/** @param {string} path */
export function isDesktopTauriRustStaged(path) {
  const p = normPosix(path);
  return p.endsWith('.rs') && p.startsWith('apps/desktop/src-tauri/');
}

/**
 * @param {string[]} stagedPaths
 * @param {{ isWindows: boolean }} options
 */
export function planRustPreCommit(stagedPaths, { isWindows }) {
  const paths = stagedPaths.filter((p) => p && p.trim());
  const runWorkspace = paths.some(isWorkspaceRustStaged);
  const runDesktop = paths.some(isDesktopTauriRustStaged);

  /** @type {Array<{ root: 'workspace' | 'desktop', command: string[], cwd: string } | { root: 'desktop', skipped: 'clippy', reason: string }>} */
  const steps = [];

  if (runWorkspace) {
    steps.push({
      root: 'workspace',
      command: ['cargo', 'fmt', '--check'],
      cwd: '.',
    });
    steps.push({
      root: 'workspace',
      command: ['cargo', 'clippy', '--locked', '--all-targets', '--', '-D', 'warnings'],
      cwd: '.',
    });
  }

  if (runDesktop) {
    steps.push({
      root: 'desktop',
      command: ['cargo', 'fmt', '--check'],
      cwd: 'apps/desktop/src-tauri',
    });
    if (isWindows) {
      steps.push({
        root: 'desktop',
        command: ['cargo', 'clippy', '--locked', '--all-targets', '--', '-D', 'warnings'],
        cwd: 'apps/desktop/src-tauri',
      });
    } else {
      steps.push({
        root: 'desktop',
        skipped: 'clippy',
        reason:
          'Desktop Tauri Clippy includes Windows-only code paths; run the hook on Windows (or `cargo clippy --locked --all-targets -- -D warnings` in apps/desktop/src-tauri) before pushing desktop Rust changes.',
      });
    }
  }

  return { runWorkspace, runDesktop, steps };
}
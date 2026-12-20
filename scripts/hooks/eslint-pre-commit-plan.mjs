/**
 * Decide which app ESLint steps the pre-commit hook should run from staged paths.
 * Shared runner entry: scripts/hooks/run-pre-commit.mjs (#219 / #222).
 */

/** @param {string} path */
function normPosix(path) {
  return path.replaceAll('\\', '/').trim();
}

/** @param {string} path */
function isAppTsFile(path, appPrefix) {
  const p = normPosix(path);
  if (!p.startsWith(appPrefix)) {
    return false;
  }
  return /\.(ts|tsx)$/.test(p);
}

/** @param {string} path */
export function isDesktopTsStaged(path) {
  return isAppTsFile(path, 'apps/desktop/');
}

/** @param {string} path */
export function isMobileTsStaged(path) {
  return isAppTsFile(path, 'apps/mobile/');
}

/**
 * @param {string[]} stagedPaths
 * @param {'apps/desktop' | 'apps/mobile'} appPrefix
 * @returns {string[]}
 */
export function stagedTsFilesForApp(stagedPaths, appPrefix) {
  const prefix = `${appPrefix}/`;
  return stagedPaths
    .map(normPosix)
    .filter((p) => isAppTsFile(p, prefix))
    .map((p) => p.slice(prefix.length))
    .filter(Boolean);
}

/** ESLint CLI flags shared by pre-commit (staged ignored files must not warn under --max-warnings 0). */
const ESLINT_PRE_COMMIT_FLAGS = ['--max-warnings', '0', '--no-warn-ignored'];

/**
 * @param {string[]} stagedPaths
 */
export function planEslintPreCommit(stagedPaths) {
  const paths = stagedPaths.filter((p) => p && p.trim());
  const runDesktop = paths.some(isDesktopTsStaged);
  const runMobile = paths.some(isMobileTsStaged);

  /** @type {Array<{ root: 'desktop' | 'mobile', command: string[], cwd: string }>} */
  const steps = [];

  if (runDesktop) {
    const files = stagedTsFilesForApp(paths, 'apps/desktop');
    if (files.length > 0) {
      steps.push({
        root: 'desktop',
        command: ['node', 'node_modules/eslint/bin/eslint.js', ...ESLINT_PRE_COMMIT_FLAGS, ...files],
        cwd: 'apps/desktop',
      });
    }
  }

  if (runMobile) {
    const files = stagedTsFilesForApp(paths, 'apps/mobile');
    if (files.length > 0) {
      steps.push({
        root: 'mobile',
        command: ['node', 'node_modules/eslint/bin/eslint.js', ...ESLINT_PRE_COMMIT_FLAGS, ...files],
        cwd: 'apps/mobile',
      });
    }
  }

  return { runDesktop, runMobile, steps };
}
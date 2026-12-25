/**
 * Reject agent scratch artifacts from commits (pre-commit + CI).
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const hooksDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(hooksDir, '../..');

/** @param {string} raw */
export function normPosix(raw) {
  return raw.replaceAll('\\', '/').trim();
}

/** @param {string} repoRelative */
export function isBlockedScratchArtifact(repoRelative) {
  const p = normPosix(repoRelative);
  if (!p) {
    return false;
  }
  if (p === '.superpowers' || p.startsWith('.superpowers/')) {
    return true;
  }
  if (p === 'tests/tdd-proof-runner.ps1') {
    return true;
  }
  const base = p.split('/').pop() ?? p;
  if (base.startsWith('pr-body') && base.endsWith('.md')) {
    return true;
  }
  if (base.includes('review-package') && base.endsWith('.diff')) {
    return true;
  }
  return false;
}

/** @param {string[]} paths */
export function findBlockedScratchArtifacts(paths) {
  const blocked = new Set();
  for (const raw of paths) {
    const p = normPosix(raw);
    if (p && isBlockedScratchArtifact(p)) {
      blocked.add(p);
    }
  }
  return [...blocked].sort();
}

/** @param {string[]} blockedPaths */
export function formatScratchArtifactFailure(blockedPaths) {
  const lines = [
    'blocked agent scratch artifact(s):',
    ...blockedPaths.map((p) => `  ${p}`),
    '',
    `Unstage with: git restore --staged -- ${blockedPaths.join(' ')}`,
  ];
  return lines.join('\n');
}

/**
 * @param {string[]} paths
 * @param {{ label?: string }} [options]
 */
export function assertNoScratchArtifacts(paths, options = {}) {
  const blocked = findBlockedScratchArtifacts(paths);
  if (blocked.length === 0) {
    return;
  }
  const label = options.label ?? 'scratch-artifact-check';
  console.error(`${label}: ${formatScratchArtifactFailure(blocked)}`);
  process.exit(1);
}

/** @returns {string[]} */
function readTrackedPaths() {
  const r = spawnSync('git', ['ls-files'], {
    cwd: repoRoot,
    encoding: 'utf8',
  });
  if (r.error || r.status !== 0) {
    console.error(
      `scratch-artifact-check: git ls-files failed${r.error ? `: ${r.error.message}` : ''}`,
    );
    process.exit(r.status ?? 1);
  }
  return r.stdout.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
}

function runCli() {
  const tracked = process.argv.includes('--tracked');
  const paths = tracked
    ? readTrackedPaths()
    : process.argv.slice(2).filter((a) => a !== '--tracked').map(normPosix).filter(Boolean);
  assertNoScratchArtifacts(paths, { label: 'scratch-artifact-check' });
}

const isMain = process.argv[1]
  && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMain) {
  runCli();
}
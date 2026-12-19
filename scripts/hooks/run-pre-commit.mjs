#!/usr/bin/env node
/**
 * Pre-commit hook runner (Rust today; ESLint hooks in #222 can call this same entry).
 */
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { planRustPreCommit } from './rust-pre-commit-plan.mjs';

const hooksDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(hooksDir, '../..');

/** @returns {string[]} */
function readStagedPaths() {
  const fromEnv = process.env.PLIX_PRE_COMMIT_STAGED;
  if (fromEnv !== undefined) {
    return fromEnv.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  }
  const r = spawnSync('git', ['diff', '--cached', '--name-only', '--diff-filter=ACMR'], {
    cwd: repoRoot,
    encoding: 'utf8',
  });
  if (r.error || r.status !== 0) {
    console.error(
      `pre-commit: git diff --cached failed${r.error ? `: ${r.error.message}` : ''}`,
    );
    process.exit(r.status ?? 1);
  }
  return r.stdout.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
}

/**
 * @param {string[]} command
 * @param {string} cwdRel
 */
function runCargo(command, cwdRel) {
  const cwd = path.resolve(repoRoot, cwdRel);
  const label = `${command.join(' ')} (cwd: ${cwdRel || '.'})`;
  console.error(`pre-commit: ${label}`);
  const r = spawnSync(command[0], command.slice(1), {
    cwd,
    stdio: 'inherit',
  });
  if (r.error) {
    console.error(`pre-commit: ${r.error.message}`);
    process.exit(1);
  }
  if (r.status !== 0) {
    process.exit(r.status ?? 1);
  }
}

const staged = readStagedPaths();
const isWindows = process.platform === 'win32';
const plan = planRustPreCommit(staged, { isWindows });

if (plan.steps.length === 0) {
  process.exit(0);
}

for (const step of plan.steps) {
  if ('skipped' in step) {
    console.error(`pre-commit: skip ${step.root} ${step.skipped}: ${step.reason}`);
    continue;
  }
  runCargo(step.command, step.cwd);
}

process.exit(0);
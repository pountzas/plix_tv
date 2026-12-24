import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import {
  findBlockedScratchArtifacts,
  formatScratchArtifactFailure,
  isBlockedScratchArtifact,
  normPosix,
} from './scratch-artifact-check.mjs';

const hooksDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(hooksDir, '../..');

test('normPosix normalizes Windows separators', () => {
  assert.equal(normPosix('apps\\mobile\\pr-body-189.md'), 'apps/mobile/pr-body-189.md');
});

test('blocks .superpowers paths', () => {
  assert.equal(isBlockedScratchArtifact('.superpowers/sdd/foo.md'), true);
  assert.equal(isBlockedScratchArtifact('.superpowers'), true);
  assert.equal(isBlockedScratchArtifact('.superpowers\\notes.txt'), true);
});

test('blocks pr-body markdown drafts anywhere in the tree', () => {
  assert.equal(isBlockedScratchArtifact('apps/mobile/pr-body-189.md'), true);
  assert.equal(isBlockedScratchArtifact('pr-body.md'), true);
  assert.equal(isBlockedScratchArtifact('draft/pr-body-tmp.md'), true);
});

test('blocks puppet tdd-proof runner script', () => {
  assert.equal(isBlockedScratchArtifact('tests/tdd-proof-runner.ps1'), true);
});

test('blocks review-package diff scratch files', () => {
  assert.equal(isBlockedScratchArtifact('review-package-241.diff'), true);
  assert.equal(isBlockedScratchArtifact('scratch/my-review-package-v2.diff'), true);
});

test('allows normal source, test, and doc paths', () => {
  const allowed = [
    'README.md',
    'AGENTS.md',
    'scripts/hooks/run-pre-commit.mjs',
    'apps/mobile/package.json',
    'crates/media-server/src/lib.rs',
    'docs/plans/foo.md',
    'tests/integration/foo.test.ts',
  ];
  for (const p of allowed) {
    assert.equal(isBlockedScratchArtifact(p), false, `expected allowed: ${p}`);
  }
});

test('findBlockedScratchArtifacts returns sorted unique hits', () => {
  const hits = findBlockedScratchArtifacts([
    'README.md',
    'apps/mobile/pr-body-189.md',
    '.superpowers/sdd/x.md',
    'apps/mobile/pr-body-189.md',
  ]);
  assert.deepEqual(hits, ['.superpowers/sdd/x.md', 'apps/mobile/pr-body-189.md']);
});

test('failure message lists paths and unstage command', () => {
  const msg = formatScratchArtifactFailure(['.superpowers/a.md', 'pr-body.md']);
  assert.match(msg, /\.superpowers\/a\.md/);
  assert.match(msg, /pr-body\.md/);
  assert.match(msg, /git restore --staged --/);
});

test('run-pre-commit exits non-zero when PLIX_PRE_COMMIT_STAGED has a blocked path', () => {
  const r = spawnSync(process.execPath, ['scripts/hooks/run-pre-commit.mjs'], {
    cwd: repoRoot,
    env: {
      ...process.env,
      PLIX_PRE_COMMIT_STAGED: '.superpowers/sdd/plan.md',
    },
    encoding: 'utf8',
  });
  assert.notEqual(r.status, 0);
  const combined = `${r.stderr ?? ''}${r.stdout ?? ''}`;
  assert.match(combined, /\.superpowers\/sdd\/plan\.md/);
  assert.match(combined, /git restore --staged/);
});

test('run-pre-commit allows normal staged paths without rust or eslint steps', () => {
  const r = spawnSync(process.execPath, ['scripts/hooks/run-pre-commit.mjs'], {
    cwd: repoRoot,
    env: {
      ...process.env,
      PLIX_PRE_COMMIT_STAGED: 'README.md',
    },
    encoding: 'utf8',
  });
  assert.equal(r.status, 0, r.stderr);
});
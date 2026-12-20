import assert from 'node:assert/strict';
import test from 'node:test';

import {
  isDesktopTsStaged,
  isMobileTsStaged,
  planEslintPreCommit,
  stagedTsFilesForApp,
} from './eslint-pre-commit-plan.mjs';

test('desktop TypeScript staging detection', () => {
  assert.equal(isDesktopTsStaged('apps/desktop/src/App.tsx'), true);
  assert.equal(isDesktopTsStaged('apps/desktop/vite.config.ts'), true);
  assert.equal(isDesktopTsStaged('apps/mobile/App.tsx'), false);
  assert.equal(isDesktopTsStaged('apps/desktop/README.md'), false);
});

test('mobile TypeScript staging detection', () => {
  assert.equal(isMobileTsStaged('apps/mobile/App.tsx'), true);
  assert.equal(isMobileTsStaged('apps/mobile/test/vitest.setup.ts'), true);
  assert.equal(isMobileTsStaged('apps/desktop/src/main.tsx'), false);
});

test('stagedTsFilesForApp returns posix paths under the app prefix', () => {
  const staged = [
    'apps/mobile/App.tsx',
    'apps/mobile/test/vitest.setup.ts',
    'apps/desktop/src/main.tsx',
    'README.md',
  ];
  assert.deepEqual(stagedTsFilesForApp(staged, 'apps/mobile'), [
    'App.tsx',
    'test/vitest.setup.ts',
  ]);
});

test('desktop-only staging runs eslint with max-warnings 0 on staged files', () => {
  const plan = planEslintPreCommit(['apps/desktop/src/foo.tsx', 'README.md']);
  assert.equal(plan.runDesktop, true);
  assert.equal(plan.runMobile, false);
  assert.equal(plan.steps.length, 1);
  assert.equal(plan.steps[0].cwd, 'apps/desktop');
  assert.deepEqual(plan.steps[0].command.slice(0, 5), [
    'node',
    'node_modules/eslint/bin/eslint.js',
    '--max-warnings',
    '0',
    '--no-warn-ignored',
  ]);
  assert.deepEqual(plan.steps[0].command.slice(5), ['src/foo.tsx']);
});

test('mobile-only staging runs eslint in apps/mobile', () => {
  const plan = planEslintPreCommit(['apps/mobile/App.tsx']);
  assert.equal(plan.runMobile, true);
  assert.equal(plan.runDesktop, false);
  assert.equal(plan.steps[0].cwd, 'apps/mobile');
  assert.ok(plan.steps[0].command.includes('--no-warn-ignored'));
  assert.deepEqual(plan.steps[0].command.slice(-1), ['App.tsx']);
});

test('non-TypeScript staging runs nothing', () => {
  const plan = planEslintPreCommit(['crates/media-server/src/lib.rs', 'package.json']);
  assert.equal(plan.runDesktop, false);
  assert.equal(plan.runMobile, false);
  assert.equal(plan.steps.length, 0);
});

test('both apps when staging spans desktop and mobile TypeScript', () => {
  const plan = planEslintPreCommit([
    'apps/desktop/src/main.tsx',
    'apps/mobile/index.ts',
  ]);
  assert.equal(plan.runDesktop, true);
  assert.equal(plan.runMobile, true);
  assert.equal(plan.steps.length, 2);
});
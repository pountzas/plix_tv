import assert from 'node:assert/strict';
import test from 'node:test';

import {
  isDesktopTauriRustStaged,
  isWorkspaceRustStaged,
  planRustPreCommit,
} from './rust-pre-commit-plan.mjs';

test('workspace staged detection', () => {
  assert.equal(isWorkspaceRustStaged('crates/media-server/src/lib.rs'), true);
  assert.equal(isWorkspaceRustStaged('build.rs'), true);
  assert.equal(isWorkspaceRustStaged('apps/desktop/src-tauri/src/lib.rs'), false);
  assert.equal(isWorkspaceRustStaged('apps/mobile/App.tsx'), false);
});

test('desktop tauri staged detection', () => {
  assert.equal(isDesktopTauriRustStaged('apps/desktop/src-tauri/src/lib.rs'), true);
  assert.equal(isDesktopTauriRustStaged('crates/media-server/src/lib.rs'), false);
});

test('workspace-only staging runs workspace fmt and clippy', () => {
  const plan = planRustPreCommit(['crates/media-db/src/lib.rs'], { isWindows: true });
  assert.equal(plan.runWorkspace, true);
  assert.equal(plan.runDesktop, false);
  assert.equal(plan.steps.length, 2);
  assert.deepEqual(plan.steps[0].command, ['cargo', 'fmt', '--check']);
  assert.deepEqual(plan.steps[1].command, ['cargo', 'clippy', '--locked', '--all-targets', '--', '-D', 'warnings']);
});

test('desktop-only staging does not run workspace clippy', () => {
  const plan = planRustPreCommit(['apps/desktop/src-tauri/src/main.rs'], { isWindows: true });
  assert.equal(plan.runWorkspace, false);
  assert.equal(plan.runDesktop, true);
  assert.equal(plan.steps.length, 2);
  assert.equal(plan.steps[0].cwd, 'apps/desktop/src-tauri');
});

test('non-rust staging runs nothing', () => {
  const plan = planRustPreCommit(['README.md', 'apps/mobile/package.json'], { isWindows: true });
  assert.equal(plan.runWorkspace, false);
  assert.equal(plan.runDesktop, false);
  assert.equal(plan.steps.length, 0);
});

test('desktop clippy is skipped off Windows with a documented reason', () => {
  const plan = planRustPreCommit(['apps/desktop/src-tauri/src/main.rs'], { isWindows: false });
  assert.equal(plan.steps.length, 2);
  assert.equal('skipped' in plan.steps[1] && plan.steps[1].skipped, 'clippy');
  assert.match(plan.steps[1].reason, /Windows/);
});

test('both roots staged when paths span workspace and desktop', () => {
  const plan = planRustPreCommit(
    ['crates/media-server/src/lib.rs', 'apps/desktop/src-tauri/src/lib.rs'],
    { isWindows: true },
  );
  assert.equal(plan.runWorkspace, true);
  assert.equal(plan.runDesktop, true);
  assert.equal(plan.steps.length, 4);
});
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const script = fileURLToPath(
  new URL('../../apps/mobile/scripts/decide-release.mjs', import.meta.url),
)

const gitEnv = {
  ...process.env,
  GIT_AUTHOR_NAME: 'Plix Test',
  GIT_AUTHOR_EMAIL: 'plix-test@example.com',
  GIT_COMMITTER_NAME: 'Plix Test',
  GIT_COMMITTER_EMAIL: 'plix-test@example.com',
}

function git(repo, args) {
  execFileSync('git', args, { cwd: repo, env: gitEnv, stdio: 'pipe' })
}

function initRepo() {
  const repo = mkdtempSync(join(process.env.TEMP || tmpdir(), 'plix-decide-'))
  git(repo, ['init', '-b', 'main'])
  mkdirSync(join(repo, 'apps/mobile/src'), { recursive: true })
  writeFileSync(join(repo, 'apps/mobile/package.json'), '{"version":"1.0.0"}\n')
  writeFileSync(join(repo, 'apps/mobile/src/App.tsx'), 'export {}\n')
  git(repo, ['add', '.'])
  git(repo, ['commit', '-m', 'chore: init mobile'])
  return repo
}

function decide(repo, extraEnv = {}) {
  const result = spawnSync(process.execPath, [script, '--check'], {
    cwd: repo,
    encoding: 'utf8',
    env: { ...gitEnv, PLIX_REPO_ROOT: repo, ...extraEnv },
  })
  assert.equal(result.status, 0, result.stderr)
  const mode = result.stdout.match(/^mode=(.*)$/m)?.[1]
  const newVersion = result.stdout.match(/^new_version=(.*)$/m)?.[1]
  return { mode, newVersion }
}

test('a javascript feat is an ota with no version bump', () => {
  const repo = initRepo()
  try {
    writeFileSync(join(repo, 'apps/mobile/src/App.tsx'), 'export const screen = 1\n')
    git(repo, ['add', '.'])
    git(repo, ['commit', '-m', 'feat: show the library'])
    const decision = decide(repo)
    assert.equal(decision.mode, 'ota')
    assert.equal(decision.newVersion, '')
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

test('a native android change is an apk bump', () => {
  const repo = initRepo()
  try {
    mkdirSync(join(repo, 'apps/mobile/android'), { recursive: true })
    writeFileSync(join(repo, 'apps/mobile/android/settings.gradle'), 'include ":app"\n')
    git(repo, ['add', '.'])
    git(repo, ['commit', '-m', 'feat: add the android project'])
    const decision = decide(repo)
    assert.equal(decision.mode, 'apk')
    assert.equal(decision.newVersion, '1.1.0')
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

test('the same commit is none after a mobile-ota tag', () => {
  const repo = initRepo()
  try {
    writeFileSync(join(repo, 'apps/mobile/src/App.tsx'), 'export const screen = 2\n')
    git(repo, ['add', '.'])
    git(repo, ['commit', '-m', 'feat: refresh the library'])
    git(repo, ['tag', 'mobile-ota-1.0.0-1'])
    const decision = decide(repo)
    assert.equal(decision.mode, 'none')
    assert.equal(decision.newVersion, '')
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

test('a desktop-only feat does not publish a mobile release', () => {
  const repo = initRepo()
  try {
    mkdirSync(join(repo, 'apps/desktop'), { recursive: true })
    writeFileSync(join(repo, 'apps/desktop/readme.txt'), 'desktop\n')
    git(repo, ['add', '.'])
    git(repo, ['commit', '-m', 'feat: update the desktop shell'])
    const decision = decide(repo)
    assert.equal(decision.mode, 'none')
    assert.equal(decision.newVersion, '')
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

test('a feat that edits app.json is an apk', () => {
  const repo = initRepo()
  try {
    writeFileSync(join(repo, 'apps/mobile/app.json'), '{"expo":{"version":"1.0.0"}}\n')
    git(repo, ['add', '.'])
    git(repo, ['commit', '-m', 'feat: add a mobile plugin'])
    const decision = decide(repo)
    assert.equal(decision.mode, 'apk')
    assert.equal(decision.newVersion, '1.1.0')
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

test('an apk marker wins over an ota marker', () => {
  const repo = initRepo()
  try {
    writeFileSync(join(repo, 'apps/mobile/src/App.tsx'), 'export const screen = 3\n')
    git(repo, ['add', '.'])
    git(repo, ['commit', '-m', 'fix: playback [apk] [ota]'])
    const decision = decide(repo)
    assert.equal(decision.mode, 'apk')
    assert.equal(decision.newVersion, '1.0.1')
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

test('a javascript feat is an ota when the apk fingerprint still matches', () => {
  const repo = initRepo()
  try {
    git(repo, ['tag', '-a', 'mobile-v1.0.0', '-m', 'plix-fingerprint:aaa111'])
    writeFileSync(join(repo, 'apps/mobile/src/App.tsx'), 'export const screen = 4\n')
    git(repo, ['add', '.'])
    git(repo, ['commit', '-m', 'feat: polish the library'])
    const decision = decide(repo, {
      PLIX_MOBILE_FINGERPRINT: 'aaa111',
      PLIX_RELEASED_MOBILE_FINGERPRINT: 'aaa111',
    })
    assert.equal(decision.mode, 'ota')
    assert.equal(decision.newVersion, '')
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

test('a javascript feat needs an apk when the fingerprint changed', () => {
  const repo = initRepo()
  try {
    git(repo, ['tag', '-a', 'mobile-v1.0.0', '-m', 'plix-fingerprint:aaa111'])
    writeFileSync(join(repo, 'apps/mobile/src/App.tsx'), 'export const screen = 5\n')
    git(repo, ['add', '.'])
    git(repo, ['commit', '-m', 'feat: tweak js after native drift'])
    const decision = decide(repo, {
      PLIX_MOBILE_FINGERPRINT: 'bbb222',
      PLIX_RELEASED_MOBILE_FINGERPRINT: 'aaa111',
    })
    assert.equal(decision.mode, 'apk')
    assert.equal(decision.newVersion, '1.1.0')
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

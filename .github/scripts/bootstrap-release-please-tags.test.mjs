import { execSync, spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, mkdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = join(here, '..', '..')
const script = join(here, 'bootstrap-release-please-tags.mjs')
const bootstrapSha = '8b2aaa9cdb7997f21c4acebfdc0ab15b200df9f1'
const componentTags = ['desktop-v0.1.0', 'mobile-v1.0.0', 'android-tv-v0.4.0']

function gitRepoFileUrl(root) {
  const toplevel = execSync('git rev-parse --show-toplevel', {
    cwd: root,
    encoding: 'utf8',
  }).trim()
  const posix = toplevel.replace(/\\/g, '/')
  return process.platform === 'win32' ? `file:///${posix}` : `file://${posix}`
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function assertTagsMentioned(output, tags) {
  for (const tag of tags) {
    const escaped = escapeRegExp(tag)
    assert.match(output, new RegExp(`(dry-run: git tag -a ${escaped} |skip ${escaped}:)`))
  }
}

function createMiniBootstrapRepo() {
  const miniRoot = mkdtempSync(join(tmpdir(), 'plix-bootstrap-mini-'))
  mkdirSync(join(miniRoot, '.github'), { recursive: true })
  cpSync(
    join(repoRoot, '.github', 'release-please-config.json'),
    join(miniRoot, '.github', 'release-please-config.json'),
  )
  cpSync(
    join(repoRoot, '.release-please-manifest.json'),
    join(miniRoot, '.release-please-manifest.json'),
  )
  execSync('git init -b main', { cwd: miniRoot, stdio: 'pipe' })
  execSync('git config user.email bootstrap@test.invalid', { cwd: miniRoot, stdio: 'pipe' })
  execSync('git config user.name bootstrap-test', { cwd: miniRoot, stdio: 'pipe' })
  execSync('git add .github/release-please-config.json .release-please-manifest.json', {
    cwd: miniRoot,
    stdio: 'pipe',
  })
  execSync('git commit -m "bootstrap test fixture"', { cwd: miniRoot, stdio: 'pipe' })
  return miniRoot
}

test('bootstrap-release-please-tags dry-run exits 0', () => {
  const out = execSync(`node "${script}" --dry-run`, {
    cwd: repoRoot,
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'],
  })
  assertTagsMentioned(out, componentTags)
})

test('bootstrap-release-please-tags dry-run exits 0 when bootstrap-sha is absent', () => {
  const miniRoot = createMiniBootstrapRepo()
  try {
    const result = spawnSync(process.execPath, [script, '--dry-run'], {
      cwd: miniRoot,
      encoding: 'utf8',
      env: { ...process.env, PLIX_REPO_ROOT: miniRoot },
    })
    assert.equal(result.status, 0, result.stderr)
    const combined = `${result.stdout}\n${result.stderr}`
    assert.match(combined, /not in this clone.*skipping ancestry check/)
    assert.match(
      result.stdout,
      new RegExp(`dry-run: git tag -a desktop-v0\\.1\\.0 ${bootstrapSha}`),
    )
    assertTagsMentioned(result.stdout, componentTags)
  } finally {
    rmSync(miniRoot, { recursive: true, force: true })
  }
})

test('bootstrap-release-please-tags fails when an existing tag points at the wrong commit', () => {
  const miniRoot = createMiniBootstrapRepo()
  try {
    execSync('git tag -a desktop-v0.1.0 -m "wrong bootstrap"', { cwd: miniRoot, stdio: 'pipe' })
    const result = spawnSync(process.execPath, [script, '--dry-run'], {
      cwd: miniRoot,
      encoding: 'utf8',
      env: { ...process.env, PLIX_REPO_ROOT: miniRoot },
    })
    assert.notEqual(result.status, 0)
    const combined = `${result.stdout}\n${result.stderr}`
    assert.match(combined, /desktop-v0\.1\.0 points at .*, expected 8b2aaa9/)
  } finally {
    rmSync(miniRoot, { recursive: true, force: true })
  }
})

test('bootstrap-release-please-tags fails without dry-run when bootstrap-sha is absent', () => {
  const miniRoot = createMiniBootstrapRepo()
  try {
    const result = spawnSync(process.execPath, [script], {
      cwd: miniRoot,
      encoding: 'utf8',
      env: { ...process.env, PLIX_REPO_ROOT: miniRoot },
    })
    assert.notEqual(result.status, 0)
    assert.match(result.stderr, /not in this clone/)
  } finally {
    rmSync(miniRoot, { recursive: true, force: true })
  }
})

test('bootstrap-release-please-tags dry-run exits 0 in a depth-1 clone', () => {
  const shallowRoot = mkdtempSync(join(tmpdir(), 'plix-bootstrap-shallow-'))
  try {
    execSync(`git clone --depth 1 --no-tags "${gitRepoFileUrl(repoRoot)}" "${shallowRoot}"`, {
      stdio: 'pipe',
    })
    const result = spawnSync(process.execPath, [script, '--dry-run'], {
      cwd: shallowRoot,
      encoding: 'utf8',
      env: { ...process.env, PLIX_REPO_ROOT: shallowRoot },
    })
    assert.equal(result.status, 0, result.stderr)
    const combined = `${result.stdout}\n${result.stderr}`
    assert.match(combined, /not in this clone.*skipping ancestry check/)
    assert.match(
      result.stdout,
      new RegExp(`dry-run: git tag -a desktop-v0\\.1\\.0 ${bootstrapSha}`),
    )
  } finally {
    rmSync(shallowRoot, { recursive: true, force: true })
  }
})
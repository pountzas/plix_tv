import { execSync, spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = join(here, '..', '..')
const script = join(here, 'bootstrap-release-please-tags.mjs')
const bootstrapSha = '8b2aaa9cdb7997f21c4acebfdc0ab15b200df9f1'

const componentPaths = [
  ['desktop', 'apps/desktop'],
  ['mobile', 'apps/mobile'],
  ['android-tv', 'apps/android-tv'],
]

function componentTagsFromRepoRoot(root) {
  const manifest = JSON.parse(
    readFileSync(join(root, '.release-please-manifest.json'), 'utf8'),
  )
  return componentPaths.map(([component, path]) => {
    const version = manifest[path]
    if (typeof version !== 'string' || version.length === 0) {
      throw new Error(`missing manifest version for ${path}`)
    }
    return `${component}-v${version}`
  })
}

const componentTags = componentTagsFromRepoRoot(repoRoot)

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

function pinBootstrapShaToInitialCommit(miniRoot) {
  const initialSha = execSync('git rev-parse HEAD', {
    cwd: miniRoot,
    encoding: 'utf8',
  }).trim()
  const configPath = join(miniRoot, '.github', 'release-please-config.json')
  const config = JSON.parse(readFileSync(configPath, 'utf8'))
  config['bootstrap-sha'] = initialSha
  writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`)
  execSync('git add .github/release-please-config.json', { cwd: miniRoot, stdio: 'pipe' })
  execSync('git commit -m "pin bootstrap-sha for tests"', { cwd: miniRoot, stdio: 'pipe' })
  return {
    bootstrapSha: initialSha,
    componentTags: componentTagsFromRepoRoot(miniRoot),
  }
}

function createMiniBootstrapRepoWithPinnedSha() {
  const miniRoot = createMiniBootstrapRepo()
  const pinned = pinBootstrapShaToInitialCommit(miniRoot)
  return { miniRoot, ...pinned }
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
    const fixtureTags = componentTagsFromRepoRoot(miniRoot)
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
      new RegExp(
        `dry-run: git tag -a ${escapeRegExp(fixtureTags[0])} ${bootstrapSha}`,
      ),
    )
    assertTagsMentioned(result.stdout, fixtureTags)
  } finally {
    rmSync(miniRoot, { recursive: true, force: true })
  }
})

test('bootstrap-release-please-tags fails when an existing tag points at the wrong commit', () => {
  const miniRoot = createMiniBootstrapRepo()
  try {
    const desktopTag = componentTagsFromRepoRoot(miniRoot)[0]
    execSync(`git tag -a ${desktopTag} -m "wrong bootstrap"`, {
      cwd: miniRoot,
      stdio: 'pipe',
    })
    const result = spawnSync(process.execPath, [script, '--dry-run'], {
      cwd: miniRoot,
      encoding: 'utf8',
      env: { ...process.env, PLIX_REPO_ROOT: miniRoot },
    })
    assert.notEqual(result.status, 0)
    const combined = `${result.stdout}\n${result.stderr}`
    assert.match(
      combined,
      new RegExp(`${escapeRegExp(desktopTag)} points at .*, expected 8b2aaa9`),
    )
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
      new RegExp(
        `dry-run: git tag -a ${escapeRegExp(componentTags[0])} ${bootstrapSha}`,
      ),
    )
  } finally {
    rmSync(shallowRoot, { recursive: true, force: true })
  }
})

test('bootstrap-release-please-tags dry-run with --push plans publication for new tags', () => {
  const { miniRoot, componentTags: pinnedTags } = createMiniBootstrapRepoWithPinnedSha()
  const bareRoot = mkdtempSync(join(tmpdir(), 'plix-bootstrap-dry-origin-'))
  try {
    execSync(`git init --bare -b main "${bareRoot}"`, { stdio: 'pipe' })
    execSync(`git remote add origin "${bareRoot}"`, { cwd: miniRoot, stdio: 'pipe' })
    execSync(`git push -u origin main`, { cwd: miniRoot, stdio: 'pipe' })

    const result = spawnSync(process.execPath, [script, '--dry-run', '--push'], {
      cwd: miniRoot,
      encoding: 'utf8',
      env: { ...process.env, PLIX_REPO_ROOT: miniRoot },
    })
    assert.equal(result.status, 0, result.stderr)
    assert.match(result.stdout, /dry-run: git push origin/)
    for (const tag of pinnedTags) {
      assert.match(result.stdout, new RegExp(escapeRegExp(tag)))
    }
  } finally {
    rmSync(miniRoot, { recursive: true, force: true })
    rmSync(bareRoot, { recursive: true, force: true })
  }
})

test('bootstrap-release-please-tags --push publishes tags from an earlier local-only run', () => {
  const { miniRoot, bootstrapSha: pinnedSha, componentTags: pinnedTags } =
    createMiniBootstrapRepoWithPinnedSha()
  const bareRoot = mkdtempSync(join(tmpdir(), 'plix-bootstrap-origin-'))
  try {
    execSync(`git init --bare -b main "${bareRoot}"`, { stdio: 'pipe' })
    execSync(`git remote add origin "${bareRoot}"`, { cwd: miniRoot, stdio: 'pipe' })
    execSync(`git push -u origin main`, { cwd: miniRoot, stdio: 'pipe' })

    const firstRun = spawnSync(process.execPath, [script], {
      cwd: miniRoot,
      encoding: 'utf8',
      env: { ...process.env, PLIX_REPO_ROOT: miniRoot },
    })
    assert.equal(firstRun.status, 0, firstRun.stderr)

    const pushRun = spawnSync(process.execPath, [script, '--push'], {
      cwd: miniRoot,
      encoding: 'utf8',
      env: { ...process.env, PLIX_REPO_ROOT: miniRoot },
    })
    assert.equal(pushRun.status, 0, pushRun.stderr)

    for (const tag of pinnedTags) {
      const commitOnOrigin = execSync(
        `git rev-parse "refs/tags/${tag}^{commit}"`,
        {
          cwd: bareRoot,
          encoding: 'utf8',
        },
      ).trim()
      assert.equal(commitOnOrigin, pinnedSha)
    }

    const secondPush = spawnSync(process.execPath, [script, '--push'], {
      cwd: miniRoot,
      encoding: 'utf8',
      env: { ...process.env, PLIX_REPO_ROOT: miniRoot },
    })
    assert.equal(secondPush.status, 0, secondPush.stderr)
    assert.match(secondPush.stdout, /no new tags to push/)
  } finally {
    rmSync(miniRoot, { recursive: true, force: true })
    rmSync(bareRoot, { recursive: true, force: true })
  }
})
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const here = dirname(fileURLToPath(import.meta.url))
const configPath = join(here, 'release-please-config.json')
const manifestPath = join(here, '..', '.release-please-manifest.json')

const packages = ['apps/desktop', 'apps/mobile', 'apps/android-tv']

test('release-please config lists each app with a component tag', () => {
  assert.equal(existsSync(configPath), true, 'release-please-config.json must exist')
  const config = JSON.parse(readFileSync(configPath, 'utf8'))
  assert.equal(config.packages['.'], undefined)
  assert.deepEqual(Object.keys(config.packages).sort(), [...packages].sort())

  for (const path of packages) {
    const component = path.slice('apps/'.length)
    const entry = config.packages[path]
    assert.equal(entry['include-component-in-tag'], true)
    assert.equal(entry.component, component)
    assert.doesNotMatch(entry['pull-request-title-pattern'], /\[skip ci\]/)
  }

  assert.equal(config.packages['apps/desktop']['release-type'], 'node')
  assert.equal(config.packages['apps/mobile']['release-type'], 'node')
  assert.equal(config.packages['apps/android-tv']['release-type'], 'simple')

  const desktopExtra = config.packages['apps/desktop']['extra-files']
  const desktopFiles = JSON.stringify(desktopExtra)
  assert.match(desktopFiles, /tauri\.conf\.json/)
  assert.match(desktopFiles, /\$\.version/)
  assert.match(desktopFiles, /Cargo\.toml/)
  assert.match(desktopFiles, /\$\.package\.version/)
  assert.match(desktopFiles, /\$\.workspace\.package\.version/)
  assert.ok(
    desktopExtra.some((entry) => entry.path === '/Cargo.toml'),
    'workspace Cargo.toml must use a repo-root absolute extra-files path',
  )
  for (const entry of desktopExtra) {
    assert.doesNotMatch(entry.path, /\.\./, `${entry.path} must not traverse with ..`)
  }

  assert.equal(config['bootstrap-sha'], '8b2aaa9cdb7997f21c4acebfdc0ab15b200df9f1')

  const mobileFiles = JSON.stringify(config.packages['apps/mobile']['extra-files'])
  assert.match(mobileFiles, /app\.json/)
  assert.match(mobileFiles, /\$\.expo\.version/)

  const tvFiles = JSON.stringify(config.packages['apps/android-tv']['extra-files'])
  assert.match(tvFiles, /build\.gradle\.kts/)
})

test('release-please manifest records the current app versions', () => {
  assert.equal(existsSync(manifestPath), true, '.release-please-manifest.json must exist')
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  const root = join(here, '..')
  const read = (path) => readFileSync(join(root, path), 'utf8')
  const jsonAt = (path, pick) => pick(JSON.parse(read(path)))
  const versionLine = (path, pattern) => {
    const match = read(path).match(pattern)
    assert.ok(match, `${path} must contain a version`)
    return match[1]
  }

  assert.equal(manifest['apps/desktop'], jsonAt('apps/desktop/package.json', (pkg) => pkg.version))
  assert.equal(
    manifest['apps/desktop'],
    jsonAt('apps/desktop/src-tauri/tauri.conf.json', (cfg) => cfg.version),
  )
  assert.equal(
    manifest['apps/desktop'],
    versionLine('apps/desktop/src-tauri/Cargo.toml', /^version = "([^"]+)"/m),
  )
  assert.equal(
    manifest['apps/desktop'],
    versionLine('Cargo.toml', /\[workspace\.package\]\r?\nversion = "([^"]+)"/),
  )

  assert.equal(manifest['apps/mobile'], jsonAt('apps/mobile/package.json', (pkg) => pkg.version))
  assert.equal(manifest['apps/mobile'], jsonAt('apps/mobile/app.json', (cfg) => cfg.expo.version))

  assert.equal(manifest['apps/android-tv'], read('apps/android-tv/version.txt').trim())
  assert.equal(
    manifest['apps/android-tv'],
    versionLine('apps/android-tv/build.gradle.kts', /versionName = "([^"]+)"/),
  )
})

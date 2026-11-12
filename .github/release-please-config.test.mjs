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

  const desktopFiles = JSON.stringify(config.packages['apps/desktop']['extra-files'])
  assert.match(desktopFiles, /tauri\.conf\.json/)
  assert.match(desktopFiles, /\$\.version/)
  assert.match(desktopFiles, /Cargo\.toml/)
  assert.match(desktopFiles, /\$\.package\.version/)
  assert.match(desktopFiles, /\$\.workspace\.package\.version/)

  const mobileFiles = JSON.stringify(config.packages['apps/mobile']['extra-files'])
  assert.match(mobileFiles, /app\.json/)
  assert.match(mobileFiles, /\$\.expo\.version/)

  const tvFiles = JSON.stringify(config.packages['apps/android-tv']['extra-files'])
  assert.match(tvFiles, /build\.gradle\.kts/)
})

test('release-please manifest records the current app versions', () => {
  assert.equal(existsSync(manifestPath), true, '.release-please-manifest.json must exist')
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
  assert.equal(manifest['apps/desktop'], '0.1.0')
  assert.equal(manifest['apps/mobile'], '1.0.0')
  assert.equal(manifest['apps/android-tv'], '0.4.0')
})

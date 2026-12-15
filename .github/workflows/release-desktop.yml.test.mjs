import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const here = dirname(fileURLToPath(import.meta.url))
const workflowPath = join(here, 'release-desktop.yml')
const ciPath = join(here, 'ci.yml')
const releaseDocPath = join(here, '..', '..', 'docs', 'release.md')

function jobBlock(yaml, job) {
  const lines = yaml.split(/\r?\n/)
  const start = lines.findIndex((line) => line === `  ${job}:`)
  assert.ok(start >= 0, `missing job ${job}`)
  const body = []
  for (let index = start + 1; index < lines.length; index += 1) {
    const line = lines[index]
    if (line.trim() === '') {
      body.push(line)
      continue
    }
    if (/^  [A-Za-z0-9-]+:\s*$/.test(line)) break
    body.push(line)
  }
  return body.join('\n')
}

test('release-desktop.yml ships a signed updater build on main, not on pull requests', () => {
  assert.equal(existsSync(workflowPath), true, 'release-desktop.yml must exist')
  const yaml = readFileSync(workflowPath, 'utf8')

  assert.match(yaml, /^on:\s*$/m)
  assert.match(yaml, /^\s*branches:\s*\[main\]\s*$/m)
  assert.match(yaml, /workflow_dispatch/)
  assert.match(yaml, /\^desktop-v/)
  assert.doesNotMatch(yaml, /pull_request/)
  assert.match(yaml, /googleapis\/release-please-action@/)
  assert.match(yaml, /include-component-in-tag:\s*true/)
  assert.match(yaml, /config-file:\s*\.github\/release-please-config\.json/)
  assert.match(yaml, /manifest-file:\s*\.release-please-manifest\.json/)
  assert.match(yaml, /apps\/desktop--release_created/)
  assert.match(yaml, /apps\/desktop--tag_name/)

  assert.match(yaml, /validate-release-secrets/)
  assert.match(yaml, /TAURI_SIGNING_PRIVATE_KEY/)
  assert.match(yaml, /TAURI_SIGNING_PRIVATE_KEY_PASSWORD/)
  assert.doesNotMatch(yaml, /continue-on-error:\s*true/)

  assert.match(yaml, /publish-updater-metadata/)
  assert.match(yaml, /generate-latest-json\.mjs/)
  assert.match(yaml, /gh release upload/)
  assert.match(yaml, /node-version:\s*22\b/)
  assert.match(yaml, /cargo build --release -p media-server/)
  assert.match(yaml, /media-server-x86_64-pc-windows-msvc\.exe/)
  assert.match(yaml, /download-windows-sidecars\.mjs/)
  assert.match(yaml, /npm run tauri build/)
  assert.doesNotMatch(yaml, /\[skip ci\]/)

  const tauriConf = JSON.parse(
    readFileSync(join(here, '..', '..', 'apps', 'desktop', 'src-tauri', 'tauri.conf.json'), 'utf8'),
  )
  assert.equal(tauriConf.bundle.createUpdaterArtifacts, true)

  const updater = jobBlock(yaml, 'publish-updater-metadata')
  assert.match(updater, /generate-latest-json\.mjs/)
  assert.match(updater, /gh release upload/)
  assert.match(updater, /latest\.json/)
  assert.doesNotMatch(updater, /updater\/latest\.json/)
  assert.doesNotMatch(updater, /git push/)
  assert.doesNotMatch(updater, /\[skip ci\]/)
  assert.doesNotMatch(updater, /upload-to-blob/)
  assert.doesNotMatch(yaml, /BLOB_READ_WRITE_TOKEN/)

  assert.match(yaml, /build-android-tv-apk/)
  assert.match(yaml, /tv-apk-manifest\.mjs/)
  assert.match(yaml, /bundled-updates\/android-tv/)
  const bundleTv = jobBlock(yaml, 'build-android-tv-apk')
  assert.match(bundleTv, /:android-tv:assembleRelease/)
  assert.match(bundleTv, /validate-tv-keystore/)

  const windows = jobBlock(yaml, 'build-windows')
  assert.match(windows, /build-android-tv-apk/)
  assert.match(windows, /bundled-updates/)
  assert.ok(
    (tauriConf.bundle.resources ?? []).some((entry) =>
      String(entry).includes('bundled-updates'),
    ),
    'tauri bundle must include bundled-updates',
  )
})

test('release docs note disabled updater and a public releases repo if enabled later', () => {
  assert.equal(existsSync(releaseDocPath), true, 'docs/release.md must exist')
  const doc = readFileSync(releaseDocPath, 'utf8')
  assert.match(doc, /tauri-plugin-updater/)
  assert.match(doc, /plix_tv-releases/)
})

test('pull request ci does not bump versions or build a signed desktop release', () => {
  const ci = readFileSync(ciPath, 'utf8')
  assert.match(ci, /pull_request/)
  const ciWithoutContractTests = ci
    .replaceAll('.github/release-please-config.test.mjs', '')
    .replaceAll('.github/scripts/bootstrap-release-please-tags.test.mjs', '')
  assert.doesNotMatch(ciWithoutContractTests, /release-please/)
  assert.doesNotMatch(ci, /TAURI_SIGNING_PRIVATE_KEY/)
  assert.doesNotMatch(ci, /tauri build/)
  assert.doesNotMatch(ci, /assembleRelease/)
  assert.doesNotMatch(ci, /eas build/)
  assert.doesNotMatch(ci, /npm version/)
})

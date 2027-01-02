import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const here = dirname(fileURLToPath(import.meta.url))
const workflowPath = join(here, 'release-mobile.yml')
const easPath = join(here, '..', '..', 'apps', 'mobile', 'eas.json')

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

test('release-mobile.yml decides ota without bumping and builds an apk from a mobile tag', () => {
  assert.equal(existsSync(workflowPath), true, 'release-mobile.yml must exist')
  const yaml = readFileSync(workflowPath, 'utf8')

  assert.doesNotMatch(yaml, /pull_request/)
  assert.match(yaml, /branches:\s*\[main\]/)
  assert.match(yaml, /mobile-v\*/)
  assert.match(yaml, /workflow_dispatch/)
  assert.match(yaml, /decide-release\.mjs/)
  assert.match(yaml, /node-version:\s*22\b/)
  assert.match(yaml, /EXPO_TOKEN/)
  assert.doesNotMatch(yaml, /continue-on-error:\s*true/)
  assert.doesNotMatch(yaml, /bump-version/)

  const ota = jobBlock(yaml, 'publish-ota')
  assert.match(ota, /needs\.decide\.outputs\.mode\s*==\s*'ota'/)
  assert.match(ota, /eas update/)
  assert.doesNotMatch(ota, /npm version/)
  assert.doesNotMatch(ota, /git commit/)
  assert.doesNotMatch(ota, /eas build/)
  assert.match(ota, /mobile-ota-/)
  assert.match(ota, /git log -1 --pretty=%s/)

  const decide = jobBlock(yaml, 'decide')
  assert.match(decide, /PLIX_RELEASE_FINGERPRINT_FILE/)
  assert.match(decide, /apk-fingerprint\.json/)

  const apk = jobBlock(yaml, 'build-apk')
  assert.match(apk, /Validate release tag/)
  assert.match(apk, /TAG_INPUT:/)
  assert.match(apk, /\^mobile-v\[0-9\]\+\\.\[0-9\]\+\\.\[0-9\]\+\$/)
  assert.match(apk, /PLIX_RELEASE_TAG/)
  assert.match(apk, /fingerprint\.json/)
  assert.match(apk, /mobile-fingerprint\.mjs/)
  assert.match(apk, /eas-cli build/)
  assert.match(apk, /--local\b/)
  assert.match(apk, /--profile production/)
  assert.match(apk, /setup-android/)
  assert.doesNotMatch(apk, /--wait\b/)
  assert.doesNotMatch(apk, /buildUrl/)
  assert.doesNotMatch(apk, /npm version/)
  assert.doesNotMatch(apk, /git commit/)
})

test('release-mobile dispatch can rebuild an APK from a source ref other than the tag', () => {
  const yaml = readFileSync(workflowPath, 'utf8')
  assert.match(yaml, /source_ref/)
  const apk = jobBlock(yaml, 'build-apk')
  assert.match(apk, /inputs\.source_ref/)
})

test('eas.json keeps the mobile version local and builds a production apk', () => {
  assert.equal(existsSync(easPath), true, 'apps/mobile/eas.json must exist')
  const eas = JSON.parse(readFileSync(easPath, 'utf8'))
  assert.equal(eas.cli.appVersionSource, 'local')
  assert.equal(eas.build.production.android.buildType, 'apk')
  assert.equal(eas.build.production.channel, 'production')
  assert.equal(eas.build.preview.channel, 'preview')
})

import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const here = dirname(fileURLToPath(import.meta.url))
const workflowPath = join(here, 'release-android-tv.yml')
const gradlePath = join(here, '..', '..', 'apps', 'android-tv', 'build.gradle.kts')
const ciPath = join(here, 'ci.yml')

test('release-android-tv.yml assembles a release apk from an android-tv tag', () => {
  assert.equal(existsSync(workflowPath), true, 'release-android-tv.yml must exist')
  const yaml = readFileSync(workflowPath, 'utf8')

  assert.doesNotMatch(yaml, /pull_request/)
  assert.match(yaml, /android-tv-v\*/)
  assert.match(yaml, /workflow_dispatch/)
  assert.match(yaml, /Validate release tag/)
  assert.match(yaml, /TAG_INPUT:/)
  assert.match(yaml, /\^android-tv-v\[0-9\]\+\\.\[0-9\]\+\\.\[0-9\]\+\$/)
  assert.match(yaml, /PLIX_RELEASE_TAG/)
  assert.match(yaml, /:android-tv:assembleRelease/)
  assert.match(yaml, /plixRequireReleaseSigning=true/)
  assert.match(yaml, /plixVersionCode/)
  assert.match(yaml, /java-version:\s*21\b/)
  assert.match(yaml, /gh release upload/)
  assert.match(yaml, /ANDROID_KEYSTORE_BASE64/)
  assert.match(yaml, /Validate release keystore secrets/)
  assert.match(yaml, /ANDROID_KEYSTORE_PASSWORD/)
  assert.doesNotMatch(yaml, /continue-on-error:\s*true/)
  assert.doesNotMatch(yaml, /npm version/)
})

test('android tv versionCode changes only when the release workflow passes it', () => {
  const gradle = readFileSync(gradlePath, 'utf8')
  assert.match(gradle, /plixVersionCode/)
  assert.match(gradle, /x-release-please-version/)
  assert.match(gradle, /ANDROID_KEYSTORE_PATH/)
  assert.match(gradle, /signingConfigs\.getByName\("debug"\)/)
  const ci = readFileSync(ciPath, 'utf8')
  assert.doesNotMatch(ci, /plixVersionCode/)
  assert.doesNotMatch(ci, /assembleRelease/)
})

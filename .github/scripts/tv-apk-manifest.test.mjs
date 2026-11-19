import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import assert from 'node:assert/strict'

import { buildManifestFields, versionCodeFromSemver, writeTvApkManifest } from './tv-apk-manifest.mjs'

test('versionCodeFromSemver matches MAJOR*10000+MINOR*100+PATCH', () => {
  assert.equal(versionCodeFromSemver('1.2.3'), 10203)
  assert.equal(versionCodeFromSemver('0.4.0'), 400)
  assert.equal(versionCodeFromSemver('12.34.56'), 123456)
})

test('buildManifestFields includes sha256 size and default apk name', () => {
  const dir = mkdtempSync(join(process.env.TEMP || tmpdir(), 'plix-tv-manifest-'))
  try {
    const apk = join(dir, 'plix-tv.apk')
    const bytes = Buffer.from('apk-bytes-for-test')
    writeFileSync(apk, bytes)
    const sha256 = createHash('sha256').update(bytes).digest('hex')

    const manifest = buildManifestFields({
      versionName: '1.2.3',
      apkPath: apk,
    })

    assert.equal(manifest.versionName, '1.2.3')
    assert.equal(manifest.versionCode, 10203)
    assert.equal(manifest.sha256, sha256)
    assert.equal(manifest.size, bytes.length)
    assert.equal(manifest.fileName, 'plix-tv.apk')
    assert.equal(manifest.minSdk, 23)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('writeTvApkManifest writes camelCase JSON beside the apk', () => {
  const dir = mkdtempSync(join(process.env.TEMP || tmpdir(), 'plix-tv-manifest-write-'))
  try {
    const apk = join(dir, 'plix-tv.apk')
    writeFileSync(apk, Buffer.from('apk'))
    const manifestPath = writeTvApkManifest({
      versionName: '0.4.0',
      apkPath: apk,
      outputDir: dir,
    })

    assert.equal(manifestPath, join(dir, 'manifest.json'))
    const parsed = JSON.parse(readFileSync(manifestPath, 'utf8'))
    assert.equal(parsed.versionName, '0.4.0')
    assert.equal(parsed.versionCode, 400)
    assert.equal(parsed.fileName, 'plix-tv.apk')
    assert.equal(parsed.minSdk, 23)
    assert.ok(parsed.sha256)
    assert.equal(parsed.size, 3)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
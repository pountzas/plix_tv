import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const here = dirname(fileURLToPath(import.meta.url))
const workflowPath = join(here, 'build-apps.yml')

function eventBlock(yaml, event) {
  const lines = yaml.split(/\r?\n/)
  const start = lines.findIndex((line) => new RegExp(`^\\s*${event}:\\s*$`).test(line))
  if (start < 0) return ''
  const indent = lines[start].match(/^(\s*)/)[1].length
  const body = []
  for (let index = start + 1; index < lines.length; index += 1) {
    const line = lines[index]
    if (line.trim() === '') {
      body.push(line)
      continue
    }
    const lineIndent = line.match(/^(\s*)/)[1].length
    if (lineIndent <= indent) break
    body.push(line)
  }
  return body.join('\n')
}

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

const RELEASE_SECRETS = [
  'TAURI_SIGNING_PRIVATE_KEY',
  'TAURI_SIGNING_PRIVATE_KEY_PASSWORD',
  'EXPO_TOKEN',
  'ANDROID_KEYSTORE',
  'RELEASE_PLEASE_TOKEN',
]

test('build-apps.yml runs after dev merges into main or on workflow_dispatch only', () => {
  assert.equal(existsSync(workflowPath), true, 'build-apps.yml must exist')
  const yaml = readFileSync(workflowPath, 'utf8')

  const pullRequest = eventBlock(yaml, 'pull_request')
  assert.match(pullRequest, /types:\s*\[closed\]/)
  assert.match(pullRequest, /branches:\s*\[main\]/)

  assert.match(yaml, /workflow_dispatch/)
  assert.doesNotMatch(yaml, /branches:\s*\[dev\]/)

  const promotionGuards = [
    /github\.event_name == 'workflow_dispatch'/,
    /github\.event\.pull_request\.merged == true/,
    /github\.event\.pull_request\.head\.ref == 'dev'/,
    /github\.event\.pull_request\.head\.repo\.full_name == github\.repository/,
  ]

  for (const job of [
    'build-desktop-windows',
    'build-android-tv',
    'build-mobile-android',
    'publish-prerelease',
  ]) {
    const block = jobBlock(yaml, job)
    for (const guard of promotionGuards) {
      assert.match(block, guard)
    }
  }

  assert.match(yaml, /concurrency:\s*\n\s*group:\s*build-apps-\$\{\{/)
  assert.match(yaml, /cancel-in-progress:\s*false/)

  assert.match(yaml, /permissions:\s*\n\s*contents:\s*read/m)
  const publish = jobBlock(yaml, 'publish-prerelease')
  assert.match(publish, /permissions:\s*\n\s*contents:\s*write/m)
  assert.doesNotMatch(yaml, /^permissions:\s*\n\s*contents:\s*write/m)
})

test('build-apps.yml builds unsigned desktop, TV and mobile APKs without release secrets', () => {
  const yaml = readFileSync(workflowPath, 'utf8')
  for (const secret of RELEASE_SECRETS) {
    assert.doesNotMatch(yaml, new RegExp(secret))
  }
  assert.doesNotMatch(yaml, /eas build/)
  assert.doesNotMatch(yaml, /release-please/)
  assert.doesNotMatch(yaml, /plixRequireReleaseSigning/)

  const desktop = jobBlock(yaml, 'build-desktop-windows')
  assert.match(desktop, /runs-on:\s*windows-latest/)
  assert.match(desktop, /merge_commit_sha/)
  assert.match(desktop, /persist-credentials:\s*false/)
  assert.match(desktop, /cargo build --release -p media-server/)
  assert.match(desktop, /media-server-x86_64-pc-windows-msvc\.exe/)
  assert.match(desktop, /download-windows-sidecars\.mjs/)
  assert.match(
    desktop,
    /npm run tauri build -- --config src-tauri\/tauri\.local\.conf\.json/,
  )
  assert.doesNotMatch(desktop, /bundled-updates/)
  assert.doesNotMatch(desktop, /download-artifact/)

  const tv = jobBlock(yaml, 'build-android-tv')
  assert.match(tv, /:android-tv:assembleRelease/)
  assert.match(tv, /upload-artifact@[0-9a-f]{40}/)

  const mobile = jobBlock(yaml, 'build-mobile-android')
  assert.match(mobile, /expo prebuild --platform android/)
  assert.match(mobile, /assembleRelease/)
  assert.match(mobile, /gradle-wrapper\.properties/)
  assert.match(mobile, /gradle-8\.13-bin\.zip/)
  assert.match(mobile, /gradle-\[89\]\\.\[0-9\]\+\(\\.\[0-9\]\+\)\?-bin\\\.zip/)

  for (const block of [desktop, tv, mobile]) {
    assert.match(block, /if-no-files-found:\s*error/)
    assert.match(block, /retention-days:\s*1/)
  }
})

test('publish-prerelease creates or updates a promo prerelease without becoming latest', () => {
  const yaml = readFileSync(workflowPath, 'utf8')
  const publish = jobBlock(yaml, 'publish-prerelease')
  assert.match(publish, /needs:\s*\[build-desktop-windows, build-android-tv, build-mobile-android\]/)
  assert.match(publish, /download-artifact@[0-9a-f]{40}/)
  assert.match(publish, /gh release create/)
  assert.match(publish, /gh release upload/)
  assert.match(publish, /--clobber/)
  assert.match(publish, /--prerelease/)
  assert.match(publish, /--latest=false/)
  assert.match(publish, /promo-/)
  assert.match(publish, /plix-android-tv-/)
  assert.match(publish, /plix-mobile-/)
  assert.match(publish, /GH_TOKEN:\s*\$\{\{\s*github\.token\s*\}\}/)
  assert.doesNotMatch(publish, /GITHUB_TOKEN:\s*\$\{\{\s*secrets\./)
})

test('every build-apps uses: line is pinned to a 40-char commit SHA with a version comment', () => {
  const yaml = readFileSync(workflowPath, 'utf8')
  for (const line of yaml.split(/\r?\n/)) {
    const match = line.match(/^\s*(?:-\s*)?uses:\s*(\S+)(.*)$/)
    if (!match || match[1].startsWith('./')) continue
    assert.match(match[1], /@[0-9a-f]{40}$/, `unpinned action ${match[1]}`)
    assert.match(match[2], /^\s+#\s*\S+/, `missing version comment on ${match[1]}`)
  }
})
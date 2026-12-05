import { appendFileSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  currentMobileFingerprint,
  readReleasedMobileFingerprint,
} from './mobile-fingerprint.mjs'

const repoRoot =
  process.env.PLIX_REPO_ROOT ??
  join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')

const nativeFiles = new Set([
  'apps/mobile/app.config.ts',
  'apps/mobile/app.json',
  'apps/mobile/eas.json',
  'apps/mobile/package.json',
  'apps/mobile/package-lock.json',
])

const nativePrefixes = [
  'apps/mobile/plugins/',
  'apps/mobile/android/',
  'apps/mobile/ios/',
  'apps/mobile/assets/',
]

function git(args) {
  return execFileSync('git', ['-C', repoRoot, ...args], {
    encoding: 'utf8',
  }).trim()
}

function isNative(file) {
  const path = file.replaceAll('\\', '/')
  if (nativeFiles.has(path)) return true
  return nativePrefixes.some((prefix) => path.startsWith(prefix))
}

function classify(subject, body) {
  const text = `${subject}\n${body}`
  const breaking = /BREAKING CHANGE/.test(body) || /^[a-z]+(?:\([^)]+\))?!:/.test(subject)
  const apkMarker = /\[apk\]/.test(text) || /^release:/.test(subject)
  const feat = /^feat(?:\([^)]+\))?!?:/.test(subject)
  const fix = /^fix(?:\([^)]+\))?!?:/.test(subject)
  if (!breaking && !apkMarker && !feat && !fix) return null
  const level = breaking ? 'major' : feat ? 'minor' : 'patch'
  return { level, apk: apkMarker || breaking }
}

function latestTag(patterns) {
  const tags = git(['tag', '--list', ...patterns]).split(/\r?\n/).filter(Boolean)
  let best = null
  let bestTime = -1
  for (const tag of tags) {
    const time = Number(git(['log', '-1', '--format=%ct', tag]))
    if (time >= bestTime) {
      best = tag
      bestTime = time
    }
  }
  return best
}

function readCommits(fromTag) {
  const subjectArgs = ['log', '--pretty=format:%H%x1f%s%x1f%b%x1e']
  const fileArgs = ['log', '--name-only', '--pretty=format:%H']
  if (fromTag) {
    const range = `${fromTag}..HEAD`
    subjectArgs.push(range)
    fileArgs.push(range)
  }
  const subjects = new Map()
  for (const record of git(subjectArgs).split('\x1e')) {
    if (!record.trim()) continue
    const [hash, subject = '', body = ''] = record.trim().split('\x1f')
    subjects.set(hash, classify(subject, body))
  }

  const commits = []
  let current = null
  for (const line of git(fileArgs).split(/\r?\n/)) {
    if (!line) continue
    if (/^[0-9a-f]{7,40}$/.test(line)) {
      const classified = subjects.get(line)
      current = {
        level: classified?.level ?? null,
        apk: classified?.apk ?? false,
        files: [],
      }
      commits.push(current)
      continue
    }
    if (current) current.files.push(line.trim())
  }
  return commits
}

function highest(commits) {
  if (commits.some((commit) => commit.level === 'major')) return 'major'
  if (commits.some((commit) => commit.level === 'minor')) return 'minor'
  return 'patch'
}

function baseVersion() {
  const tag = latestTag(['mobile-v*'])
  const tagged = tag?.match(/(\d+)\.(\d+)\.(\d+)/)
  if (tagged) return tagged.slice(1).map(Number)
  const pkg = JSON.parse(readFileSync(join(repoRoot, 'apps/mobile/package.json'), 'utf8'))
  const match = String(pkg.version).match(/(\d+)\.(\d+)\.(\d+)/)
  if (!match) {
    console.error('apps/mobile/package.json has no semver')
    process.exit(1)
  }
  return match.slice(1).map(Number)
}

function bump(version, level) {
  const [major, minor, patch] = version
  if (level === 'major') return `${major + 1}.0.0`
  if (level === 'minor') return `${major}.${minor + 1}.0`
  return `${major}.${minor}.${patch + 1}`
}

function touchesMobile(commit) {
  return commit.files.some((file) => file.replaceAll('\\', '/').startsWith('apps/mobile/'))
}

function decide() {
  const shipTag = latestTag(['mobile-v*', 'mobile-ota-*'])
  const shipCommits = readCommits(shipTag).filter(
    (commit) => commit.level && touchesMobile(commit),
  )
  if (shipCommits.length === 0) return { mode: 'none', newVersion: '' }

  const commitApk = shipCommits.some(
    (commit) => commit.apk || commit.files.some(isNative),
  )
  let fingerprintApk = false
  try {
    const released = readReleasedMobileFingerprint({ latestTag, git })
    if (released != null) {
      const current = currentMobileFingerprint()
      fingerprintApk = current !== released
    }
  } catch (error) {
    console.error(String(error?.message ?? error))
    process.exit(1)
  }
  const apk = commitApk || fingerprintApk
  if (!apk) return { mode: 'ota', newVersion: '' }

  const versionTag = latestTag(['mobile-v*'])
  const versionCommits = readCommits(versionTag).filter(
    (commit) => commit.level && touchesMobile(commit),
  )
  const level = highest(versionCommits.length > 0 ? versionCommits : shipCommits)
  return { mode: 'apk', newVersion: bump(baseVersion(), level) }
}

const decision = decide()
const output = `mode=${decision.mode}\nnew_version=${decision.newVersion}\n`
if (process.env.GITHUB_OUTPUT) {
  appendFileSync(process.env.GITHUB_OUTPUT, output)
}
process.stdout.write(output)

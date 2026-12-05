import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const mobileRoot = join(dirname(fileURLToPath(import.meta.url)), '..')

export function parseFingerprintJson(text) {
  const parsed = JSON.parse(text)
  const hash = parsed?.hash
  if (typeof hash !== 'string' || !hash) {
    throw new Error('fingerprint JSON has no hash')
  }
  return hash
}

function runFingerprintGenerate(platform) {
  const localCli = join(mobileRoot, 'node_modules', '@expo', 'fingerprint', 'bin', 'cli.js')
  const args = ['fingerprint:generate', '--platform', platform]
  const result = existsSync(localCli)
    ? spawnSync(process.execPath, [localCli, ...args], {
        cwd: mobileRoot,
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
      })
    : spawnSync('npx', ['@expo/fingerprint', ...args], {
        cwd: mobileRoot,
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
      })
  if (result.status !== 0) {
    const detail = result.stderr?.trim() || result.stdout?.trim() || `exit ${result.status}`
    throw new Error(`mobile fingerprint generate failed: ${detail}`)
  }
  return parseFingerprintJson(result.stdout)
}

export function currentMobileFingerprint() {
  if (process.env.PLIX_MOBILE_FINGERPRINT) {
    return process.env.PLIX_MOBILE_FINGERPRINT
  }
  return runFingerprintGenerate('android')
}

export function readReleasedMobileFingerprint({ latestTag, git }) {
  if (process.env.PLIX_RELEASED_MOBILE_FINGERPRINT !== undefined) {
    const value = process.env.PLIX_RELEASED_MOBILE_FINGERPRINT
    return value === '' ? null : value
  }
  const file = process.env.PLIX_RELEASE_FINGERPRINT_FILE
  if (file) {
    return parseFingerprintJson(readFileSync(file, 'utf8'))
  }
  const tag = latestTag(['mobile-v*'])
  if (!tag) return null
  const contents = git(['tag', '-l', '--format=%(contents)', tag])
  const annotated = contents.match(/plix-fingerprint:([a-f0-9]+)/i)?.[1]
  if (annotated) return annotated
  try {
    const json = git(['show', `${tag}:apps/mobile/apk-fingerprint.json`])
    return parseFingerprintJson(json)
  } catch {
    return null
  }
}

const entry = process.argv[1] ? pathToFileURL(process.argv[1]).href : ''
if (entry === import.meta.url) {
  const outPath = process.argv[2]
  const payload = JSON.stringify({ hash: currentMobileFingerprint() }, null, 2) + '\n'
  if (outPath) {
    writeFileSync(outPath, payload)
  } else {
    process.stdout.write(payload)
  }
}
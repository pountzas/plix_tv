import { createHash } from 'node:crypto'
import { readFileSync, statSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { basename, join } from 'node:path'

export function versionCodeFromSemver(versionName) {
  const parts = versionName.trim().split('.')
  if (parts.length !== 3) {
    throw new Error(`versionName must be MAJOR.MINOR.PATCH, got ${versionName}`)
  }
  const [major, minor, patch] = parts.map((part) => Number(part))
  if ([major, minor, patch].some((value) => !Number.isInteger(value) || value < 0)) {
    throw new Error(`versionName must use non-negative integers, got ${versionName}`)
  }
  if (minor > 99 || patch > 99) {
    throw new Error(`versionName minor and patch must be 0-99, got ${versionName}`)
  }
  return major * 10000 + minor * 100 + patch
}

export function buildManifestFields({
  versionName,
  apkPath,
  minSdk = 23,
  fileName = 'plix-tv.apk',
}) {
  const bytes = readFileSync(apkPath)
  const sha256 = createHash('sha256').update(bytes).digest('hex')
  const { size } = statSync(apkPath)
  return {
    versionName,
    versionCode: versionCodeFromSemver(versionName),
    sha256,
    size,
    fileName,
    minSdk,
  }
}

export function writeTvApkManifest({ versionName, apkPath, outputDir, minSdk = 23, fileName }) {
  const resolvedName = fileName ?? basename(apkPath)
  const manifest = buildManifestFields({
    versionName,
    apkPath,
    minSdk,
    fileName: resolvedName,
  })
  const manifestPath = join(outputDir, 'manifest.json')
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`)
  return manifestPath
}

function main() {
  const versionName = process.env.TV_VERSION_NAME
  const apkPath = process.env.TV_APK_PATH
  const outputDir = process.env.TV_OUTPUT_DIR
  if (!versionName || !apkPath || !outputDir) {
    console.error('TV_VERSION_NAME, TV_APK_PATH, and TV_OUTPUT_DIR are required')
    process.exit(1)
  }
  const manifestPath = writeTvApkManifest({ versionName, apkPath, outputDir })
  console.log(`Wrote ${manifestPath}`)
}

const isCli = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]
if (isCli) {
  main()
}
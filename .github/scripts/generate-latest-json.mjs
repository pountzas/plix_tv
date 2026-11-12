import { readFileSync, writeFileSync } from 'node:fs'
import { basename } from 'node:path'

const tag = process.env.RELEASE_TAG
if (!tag) {
  console.error('RELEASE_TAG is required')
  process.exit(1)
}

const versionMatch = tag.match(/(\d+\.\d+\.\d+)$/)
if (!versionMatch) {
  console.error(`RELEASE_TAG ${tag} has no semver`)
  process.exit(1)
}

const version = versionMatch[1]
const repo = process.env.GITHUB_REPOSITORY ?? 'pountzas/plix_tv'
const baseUrl = `https://github.com/${repo}/releases/download/${tag}`

function releaseAssetName(filePath) {
  return basename(filePath).replace(/ /g, '.')
}

function readSignature(sigPath) {
  return readFileSync(sigPath, 'utf8').trim()
}

function addPlatform(platforms, platformKey, installerPath, sigPath) {
  if (!installerPath || !sigPath) return
  platforms[platformKey] = {
    url: `${baseUrl}/${encodeURIComponent(releaseAssetName(installerPath))}`,
    signature: readSignature(sigPath),
  }
}

const platforms = {}
addPlatform(platforms, 'windows-x86_64', process.env.WINDOWS_INSTALLER, process.env.WINDOWS_SIG)
addPlatform(
  platforms,
  'windows-x86_64-nsis',
  process.env.WINDOWS_INSTALLER,
  process.env.WINDOWS_SIG,
)

if (Object.keys(platforms).length === 0) {
  console.error('No updater platforms were configured')
  process.exit(1)
}

const latest = {
  version,
  notes: process.env.RELEASE_NOTES ?? '',
  pub_date: new Date().toISOString(),
  platforms,
}

writeFileSync('latest.json', `${JSON.stringify(latest, null, 2)}\n`)
console.log(`Wrote latest.json for ${version}`)

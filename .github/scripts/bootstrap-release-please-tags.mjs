import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const dryRun = process.argv.includes('--dry-run')
const push = process.argv.includes('--push')

const config = JSON.parse(
  readFileSync(join(repoRoot, '.github', 'release-please-config.json'), 'utf8'),
)
const manifest = JSON.parse(
  readFileSync(join(repoRoot, '.release-please-manifest.json'), 'utf8'),
)
const sha = config['bootstrap-sha']
if (typeof sha !== 'string' || sha.length !== 40) {
  throw new Error('bootstrap-sha must be a 40-char commit SHA')
}

/** @type {Array<[component: string, path: string]>} */
const components = [
  ['desktop', 'apps/desktop'],
  ['mobile', 'apps/mobile'],
  ['android-tv', 'apps/android-tv'],
]

const tags = components.map(([component, path]) => {
  const version = manifest[path]
  if (typeof version !== 'string' || version.length === 0) {
    throw new Error(`missing manifest version for ${path}`)
  }
  return `${component}-v${version}`
})

function run(command) {
  if (dryRun) {
    console.log(`dry-run: ${command}`)
    return
  }
  execSync(command, { cwd: repoRoot, stdio: 'inherit' })
}

execSync(`git merge-base --is-ancestor ${sha} HEAD`, { cwd: repoRoot, stdio: 'pipe' })

function tagExists(tag) {
  try {
    execSync(`git rev-parse -q --verify refs/tags/${tag}`, {
      cwd: repoRoot,
      stdio: 'pipe',
    })
    return true
  } catch {
    return false
  }
}

for (const tag of tags) {
  if (tagExists(tag)) {
    console.log(`skip ${tag}: already exists`)
    continue
  }
  run(`git tag -a ${tag} ${sha} -m "release-please bootstrap (${tag})"`)
}

if (push) {
  run(`git push origin ${tags.join(' ')}`)
} else if (!dryRun) {
  console.log('tags created locally; re-run with --push to publish')
}
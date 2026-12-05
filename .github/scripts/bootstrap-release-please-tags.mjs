import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const defaultRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const repoRoot = resolve(process.env.PLIX_REPO_ROOT ?? defaultRoot)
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

function git(command, options = {}) {
  return execSync(command, {
    cwd: repoRoot,
    encoding: options.encoding ?? 'utf8',
    stdio: options.stdio ?? 'pipe',
  })
}

function isShallowRepository() {
  return git('git rev-parse --is-shallow-repository').trim() === 'true'
}

function commitExists(commitSha) {
  try {
    git(`git cat-file -e ${commitSha}^{commit}`)
    return true
  } catch {
    return false
  }
}

function assertBootstrapAncestry(commitSha) {
  if (!commitExists(commitSha)) {
    if (dryRun) {
      console.warn(
        `warn: bootstrap-sha ${commitSha} is not in this clone; skipping ancestry check (dry-run)`,
      )
      return
    }
    throw new Error(
      `bootstrap-sha ${commitSha} is not in this clone. Run git fetch --unshallow (or fetch ${commitSha}) before creating tags.`,
    )
  }
  try {
    git(`git merge-base --is-ancestor ${commitSha} HEAD`)
  } catch {
    if (dryRun && isShallowRepository()) {
      console.warn(
        `warn: could not verify bootstrap-sha ${commitSha} is an ancestor in a shallow clone; skipping ancestry check (dry-run)`,
      )
      return
    }
    throw new Error(`bootstrap-sha ${commitSha} is not an ancestor of HEAD`)
  }
}

function run(command) {
  if (dryRun) {
    console.log(`dry-run: ${command}`)
    return
  }
  execSync(command, { cwd: repoRoot, stdio: 'inherit' })
}

assertBootstrapAncestry(sha)

function tagExists(tag) {
  try {
    git(`git rev-parse -q --verify refs/tags/${tag}`)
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
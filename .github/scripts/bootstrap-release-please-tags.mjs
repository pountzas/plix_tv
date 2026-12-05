import { execFileSync } from 'node:child_process'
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

function git(args, options = {}) {
  const stdio = options.stdio ?? 'pipe'
  const execOptions = { cwd: repoRoot, stdio }
  if (stdio === 'pipe') {
    execOptions.encoding = options.encoding ?? 'utf8'
  }
  return execFileSync('git', args, execOptions)
}

function isShallowRepository() {
  return git(['rev-parse', '--is-shallow-repository']).trim() === 'true'
}

function commitExists(commitSha) {
  try {
    git(['cat-file', '-e', `${commitSha}^{commit}`])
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
    git(['merge-base', '--is-ancestor', commitSha, 'HEAD'])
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

function runGit(args) {
  const printable = `git ${args.join(' ')}`
  if (dryRun) {
    console.log(`dry-run: ${printable}`)
    return
  }
  git(args, { stdio: 'inherit' })
}

function tagCommit(tag) {
  try {
    return git(['rev-parse', '-q', '--verify', `refs/tags/${tag}^{commit}`]).trim()
  } catch {
    return null
  }
}

assertBootstrapAncestry(sha)

if (push) {
  runGit(['fetch', '--tags', 'origin'])
}

const created = []
for (const tag of tags) {
  const existing = tagCommit(tag)
  if (existing) {
    if (existing !== sha) {
      throw new Error(`${tag} points at ${existing}, expected ${sha}`)
    }
    console.log(`skip ${tag}: already exists`)
    continue
  }
  runGit(['tag', '-a', tag, sha, '-m', `release-please bootstrap (${tag})`])
  created.push(tag)
}

if (push && created.length > 0) {
  runGit(['push', 'origin', ...created])
} else if (push && created.length === 0) {
  console.log('no new tags to push')
} else if (!dryRun && created.length > 0) {
  console.log('tags created locally; re-run with --push to publish')
}
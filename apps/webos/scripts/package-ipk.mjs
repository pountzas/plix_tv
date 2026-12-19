import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const stageDir = join(root, 'stage')
const outDir = join(root, 'dist-ipk')

function run(cmd, args, cwd) {
  const result = spawnSync(cmd, args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' })
  return result.status ?? 1
}

const stageStatus = run('node', ['scripts/stage-app.mjs'], root)
if (stageStatus !== 0) {
  process.exit(stageStatus)
}

const ares = process.platform === 'win32' ? 'ares-package.cmd' : 'ares-package'
const which = spawnSync(
  process.platform === 'win32' ? 'where' : 'which',
  [ares.replace('.cmd', '')],
  { encoding: 'utf8', shell: process.platform === 'win32' },
)

if (which.status !== 0 || !which.stdout.trim()) {
  console.log('ares-package not found; skip IPK packaging (local dev only).')
  process.exit(0)
}

if (run(ares, ['-o', outDir, stageDir], root) !== 0) {
  process.exit(1)
}

if (!existsSync(outDir)) {
  console.error('ares-package did not create output directory')
  process.exit(1)
}

console.log(`IPK written under ${outDir}`)
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const outDir = join(root, 'dist-ipk')

const useShell = process.platform === 'win32'

function run(cmd, args, cwd) {
  const result = spawnSync(cmd, args, {
    cwd,
    stdio: 'inherit',
    shell: useShell,
  })
  return result.status ?? 1
}

const stageStatus = run('node', ['scripts/stage-app.mjs'], root)
if (stageStatus !== 0) {
  process.exit(stageStatus)
}

const which = spawnSync(
  process.platform === 'win32' ? 'where' : 'which',
  ['ares-package'],
  { encoding: 'utf8', shell: useShell },
)

if (which.status !== 0 || !which.stdout.trim()) {
  console.log('ares-package not found; skip IPK packaging (local dev only).')
  process.exit(0)
}

rmSync(outDir, { recursive: true, force: true })
mkdirSync(outDir, { recursive: true })

const serviceDir = join(root, 'services', 'pinned-lan-proxy')
if (!existsSync(serviceDir)) {
  console.error('Missing JS service directory:', serviceDir)
  process.exit(1)
}

if (
  run('ares-package', ['-o', 'dist-ipk', 'stage', serviceDir], root) !== 0
) {
  process.exit(1)
}

if (!existsSync(outDir)) {
  console.error('ares-package did not create output directory')
  process.exit(1)
}

console.log(`IPK written under ${outDir}`)
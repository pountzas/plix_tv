import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const staging = join(root, 'staging')

if (!existsSync(staging)) {
  console.error('staging/ missing — run npm run build:stage first')
  process.exit(1)
}

const tizenCli = process.env.TIZEN_CLI ?? 'tizen'
const packageId = 'placeholder'

const result = spawnSync(
  tizenCli,
  ['package', '-t', 'wgt', '-s', packageId, '--', staging],
  { stdio: 'inherit', shell: process.platform === 'win32' },
)

if (result.error?.code === 'ENOENT' || result.status === 127) {
  console.log('Tizen CLI not installed — skipped .wgt packaging (local-only step).')
  process.exit(0)
}

process.exit(result.status ?? 1)
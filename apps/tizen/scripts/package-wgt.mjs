import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const staging = join(root, 'staging')

function readSecurityProfile(argv) {
  if (process.env.TIZEN_PROFILE?.trim()) {
    return process.env.TIZEN_PROFILE.trim()
  }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--profile' || arg === '-s') {
      const next = argv[i + 1]
      if (next && !next.startsWith('-')) {
        return next.trim()
      }
    }
    if (arg.startsWith('--profile=')) {
      return arg.slice('--profile='.length).trim()
    }
  }
  return ''
}

if (!existsSync(staging)) {
  console.error('staging/ missing — run npm run build:stage first')
  process.exit(1)
}

const tizenCli = process.env.TIZEN_CLI ?? 'tizen'
const profile = readSecurityProfile(process.argv.slice(2))

if (!profile) {
  console.error(
    'Missing Tizen security profile: set TIZEN_PROFILE or pass --profile <Certificate Manager profile name>',
  )
  process.exit(1)
}

const result = spawnSync(
  tizenCli,
  ['package', '-t', 'wgt', '-s', profile, '--', staging],
  { stdio: 'inherit', shell: process.platform === 'win32' },
)

if (result.error?.code === 'ENOENT' || result.status === 127) {
  console.log('Tizen CLI not installed — skipped .wgt packaging (local-only step).')
  process.exit(0)
}

process.exit(result.status ?? 1)
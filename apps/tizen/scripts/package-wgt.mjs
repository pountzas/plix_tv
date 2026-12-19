import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const staging = resolve(root, 'staging')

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
  const positional = argv.find((arg) => !arg.startsWith('-'))
  if (positional) {
    return positional.trim()
  }
  return ''
}

if (!existsSync(staging)) {
  console.error('staging/ missing — run npm run build:stage first')
  process.exit(1)
}

const tizenCli = process.env.TIZEN_CLI ?? 'tizen'
const userArgs = process.argv.slice(2)
const profile = readSecurityProfile(userArgs)

if (!profile) {
  console.error(
    'Missing Tizen security profile: set TIZEN_PROFILE, pass --profile <name>, or npm run package:wgt -- <profile>',
  )
  process.exit(1)
}

const serviceTpk =
  process.env.TIZEN_LAN_PROXY_TPK?.trim() ||
  join(root, 'native', 'lan-pinned-proxy', 'build', 'lan-pinned-proxy.tpk')

const packageArgs = ['package', '-t', 'wgt', '-s', profile]
if (existsSync(serviceTpk)) {
  packageArgs.push('-k', serviceTpk)
}
packageArgs.push('--', staging)

const result = spawnSync(tizenCli, packageArgs, {
  stdio: 'inherit',
  shell: false,
})

if (result.error?.code === 'ENOENT' || result.status === 127) {
  console.log('Tizen CLI not installed — skipped .wgt packaging (local-only step).')
  process.exit(0)
}

process.exit(result.status ?? 1)
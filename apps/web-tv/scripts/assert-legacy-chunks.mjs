import { readdirSync } from 'node:fs'
import { join } from 'node:path'

const assetsDir = join(process.cwd(), 'dist', 'assets')
const files = readdirSync(assetsDir)
const legacyJs = files.filter(
  (name) => name.includes('legacy') && name.endsWith('.js'),
)
if (legacyJs.length === 0) {
  console.error('FAIL: no legacy JS chunks in dist/assets (chrome 53 build)')
  process.exit(1)
}
console.log('PROOF: legacy chunks:', legacyJs.join(', '))
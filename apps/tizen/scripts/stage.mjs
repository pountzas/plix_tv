import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const webTvDir = join(root, '..', 'web-tv')
const staging = join(root, 'staging')

function run(cmd, args, cwd) {
  const result = spawnSync(cmd, args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' })
  if (result.status !== 0) {
    process.exit(result.status ?? 1)
  }
}

if (existsSync(staging)) {
  rmSync(staging, { recursive: true, force: true })
}
mkdirSync(staging, { recursive: true })

run('npm', ['ci'], webTvDir)
run('npm', ['run', 'build'], webTvDir)
run('npm', ['run', 'build:platform'], root)

const dist = join(webTvDir, 'dist')
cpSync(dist, staging, { recursive: true })
cpSync(join(root, 'config.xml'), join(staging, 'config.xml'))
cpSync(join(root, 'icon.png'), join(staging, 'icon.png'))
mkdirSync(join(staging, 'js'), { recursive: true })
cpSync(join(root, 'dist-platform', 'platform-tizen.iife.js'), join(staging, 'js', 'platform-tizen.js'))

const indexPath = join(staging, 'index.html')
let html = readFileSync(indexPath, 'utf8')
if (!html.includes('platform-tizen.js')) {
  html = html.replace(
    '</head>',
    '    <script src="js/platform-tizen.js"></script>\n  </head>',
  )
}
if (!html.includes('bootstrapTizenPlatform')) {
  html = html.replace(
    '</body>',
    '    <script>window.PlixTizenBootstrap.bootstrapTizenPlatform();</script>\n  </body>',
  )
}
writeFileSync(indexPath, html)

console.log(`staged widget tree: ${staging}`)
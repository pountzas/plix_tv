import { spawnSync } from 'node:child_process'
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const webTvDir = join(root, '..', 'web-tv')
const stageDir = join(root, 'stage')

function run(cmd, args, cwd) {
  const result = spawnSync(cmd, args, {
    cwd,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  })
  if (result.status !== 0) {
    process.exit(result.status ?? 1)
  }
}

rmSync(stageDir, { recursive: true, force: true })
mkdirSync(stageDir, { recursive: true })

run('npm', ['ci'], webTvDir)
run('npm', ['run', 'build', '--', '--base=./'], webTvDir)
run('npm', ['run', 'verify:legacy'], webTvDir)
run('npm', ['run', 'build:platform'], root)

cpSync(join(webTvDir, 'dist'), stageDir, { recursive: true })
cpSync(join(root, 'services'), join(stageDir, 'services'), { recursive: true })

for (const file of ['appinfo.json', 'icon.png', 'largeIcon.png']) {
  copyFileSync(join(root, file), join(stageDir, file))
}

const bootstrapPath = join(root, 'src', 'platform-webos-bootstrap.js')
if (!existsSync(bootstrapPath)) {
  console.error('Missing webOS bootstrap script:', bootstrapPath)
  process.exit(1)
}
const bootstrap = readFileSync(bootstrapPath, 'utf8')
writeFileSync(join(stageDir, 'webos-platform.js'), bootstrap)

const indexPath = join(stageDir, 'index.html')
let html = readFileSync(indexPath, 'utf8')
cpSync(
  join(root, 'dist-platform', 'platform-webos.iife.js'),
  join(stageDir, 'webos-platform-bundle.js'),
)
const injection = `    <script src="webos-platform-bundle.js"></script>
    <script>window.PlixWebosBootstrap.bootstrapWebosPlatform();</script>
    <script src="./webos-platform.js"></script>
`
if (!html.includes('webos-platform-bundle.js')) {
  if (!html.includes('</head>')) {
    console.error(
      'index.html is missing </head>; cannot inject webOS platform bundle',
    )
    process.exit(1)
  }
  html = html.replace('</head>', `${injection}  </head>`)
  writeFileSync(indexPath, html)
}

console.log(`Staged webOS app at ${stageDir}`)
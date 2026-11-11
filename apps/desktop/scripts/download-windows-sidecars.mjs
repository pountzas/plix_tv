import { createWriteStream } from 'node:fs'
import { copyFile, mkdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'

const WINDOWS_SIDECAR_NAMES = ['ffmpeg', 'ffprobe', 'mpv']
const WINDOWS_TARGET_TRIPLE = 'x86_64-pc-windows-msvc'

function sidecarFileName(name) {
  return `${name}-${WINDOWS_TARGET_TRIPLE}.exe`
}

function urlEnv(name) {
  const stem = `${name}-${WINDOWS_TARGET_TRIPLE}`
  return `PLIX_URL_${stem.replaceAll('-', '_').toUpperCase()}`
}

function parseArgs(argv) {
  let print = false
  let fromDir
  const positional = []
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--print') {
      print = true
      continue
    }
    if (arg === '--from') {
      const next = argv[i + 1]
      if (!next) {
        console.error('missing directory after --from')
        process.exit(1)
      }
      fromDir = next
      i++
      continue
    }
    positional.push(arg)
  }
  return { print, fromDir, dest: positional[0] ?? 'src-tauri/binaries' }
}

const { print, fromDir, dest } = parseArgs(process.argv.slice(2))

if (print) {
  for (const name of WINDOWS_SIDECAR_NAMES) {
    console.log(join(dest, sidecarFileName(name)))
  }
} else if (fromDir) {
  await mkdir(dest, { recursive: true })
  for (const name of WINDOWS_SIDECAR_NAMES) {
    const source = join(fromDir, `${name}.exe`)
    const file = join(dest, sidecarFileName(name))
    try {
      await copyFile(source, file)
    } catch {
      console.error(`missing ${source} for ${file}`)
      process.exitCode = 1
      continue
    }
    console.log(file)
  }
} else {
  await mkdir(dest, { recursive: true })
  for (const name of WINDOWS_SIDECAR_NAMES) {
    const envName = urlEnv(name)
    const url = process.env[envName]
    const file = join(dest, sidecarFileName(name))
    if (!url) {
      console.error(`missing ${envName} for ${file}`)
      process.exitCode = 1
      continue
    }
    const response = await fetch(url)
    if (!response.ok || !response.body) {
      throw new Error(`download ${name} failed: ${response.status}`)
    }
    await mkdir(dirname(file), { recursive: true })
    await pipeline(Readable.fromWeb(response.body), createWriteStream(file))
    console.log(file)
  }
}

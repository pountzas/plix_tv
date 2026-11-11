import { createHash } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { copyFile, mkdir, rename, rm } from 'node:fs/promises'
import { join } from 'node:path'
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

function shaEnv(name) {
  return urlEnv(name).replace('PLIX_URL_', 'PLIX_SHA256_')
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
    const shaName = shaEnv(name)
    const url = process.env[envName]
    const expected = process.env[shaName]?.trim().toLowerCase()
    const file = join(dest, sidecarFileName(name))
    if (!url || !expected) {
      if (!url) console.error(`missing ${envName} for ${file}`)
      if (!expected) console.error(`missing ${shaName} for ${file}`)
      process.exitCode = 1
      continue
    }
    const response = await fetch(url)
    if (!response.ok || !response.body) {
      throw new Error(`download ${name} failed: ${response.status}`)
    }
    const partial = `${file}.part`
    const hash = createHash('sha256')
    await pipeline(
      Readable.fromWeb(response.body),
      async function* (source) {
        for await (const chunk of source) {
          hash.update(chunk)
          yield chunk
        }
      },
      createWriteStream(partial),
    )
    const actual = hash.digest('hex')
    if (actual !== expected) {
      await rm(partial, { force: true })
      throw new Error(`${name} sha256 mismatch: expected ${expected}, got ${actual}`)
    }
    await rename(partial, file)
    console.log(file)
  }
}

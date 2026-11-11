import { createWriteStream } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { Readable } from 'node:stream'

export const MAC_SIDECAR_FILES = [
  'ffmpeg-aarch64-apple-darwin',
  'ffmpeg-x86_64-apple-darwin',
  'ffprobe-aarch64-apple-darwin',
  'ffprobe-x86_64-apple-darwin',
  'mpv-aarch64-apple-darwin',
  'mpv-x86_64-apple-darwin',
]

const print = process.argv.includes('--print')
const dest = process.argv.slice(2).find((arg) => arg !== '--print') ?? 'src-tauri/binaries'

if (print) {
  for (const name of MAC_SIDECAR_FILES) {
    console.log(join(dest, name))
  }
} else {
  await mkdir(dest, { recursive: true })
  for (const name of MAC_SIDECAR_FILES) {
    const url = process.env[`PLIX_URL_${name.replaceAll('-', '_').toUpperCase()}`]
    const file = join(dest, name)
    if (!url) {
      console.error(`missing PLIX_URL_${name.replaceAll('-', '_').toUpperCase()} for ${file}`)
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

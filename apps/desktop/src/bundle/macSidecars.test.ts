import { execFile, execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { crc32 } from 'node:zlib'
/* eslint-disable @typescript-eslint/no-dynamic-delete, @typescript-eslint/no-unnecessary-condition -- process.env cleanup in integration tests */
import { expect, test } from 'vitest'
import { MAC_SIDECAR_NAMES, macSidecarFileNames } from './macSidecars'

function storedZip(name: string, data: Buffer): Buffer {
  const n = Buffer.from(name)
  const crc = crc32(data)
  const local = Buffer.alloc(30)
  local.writeUInt32LE(0x04034b50, 0)
  local.writeUInt16LE(20, 4)
  local.writeUInt32LE(crc, 14)
  local.writeUInt32LE(data.length, 18)
  local.writeUInt32LE(data.length, 22)
  local.writeUInt16LE(n.length, 26)
  const central = Buffer.alloc(46)
  central.writeUInt32LE(0x02014b50, 0)
  central.writeUInt16LE(20, 4)
  central.writeUInt16LE(20, 6)
  central.writeUInt32LE(crc, 16)
  central.writeUInt32LE(data.length, 20)
  central.writeUInt32LE(data.length, 24)
  central.writeUInt16LE(n.length, 28)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(1, 8)
  end.writeUInt16LE(1, 10)
  end.writeUInt32LE(46 + n.length, 12)
  end.writeUInt32LE(30 + n.length + data.length, 16)
  return Buffer.concat([local, n, data, central, n, end])
}

function expectExecutable(path: string) {
  if (process.platform === 'win32') return
  expect(statSync(path).mode & 0o111).not.toBe(0)
}

const here = dirname(fileURLToPath(import.meta.url))
const tauriDir = join(here, '../../src-tauri')
const macConf = JSON.parse(readFileSync(join(tauriDir, 'tauri.macos.conf.json'), 'utf8')) as {
  bundle: { externalBin: string[]; macOS: { files: Record<string, string> } }
}

test('mac sidecar names cover ffmpeg, ffprobe, and mpv on both darwin triples', () => {
  expect(macSidecarFileNames()).toEqual([
    'ffmpeg-aarch64-apple-darwin',
    'ffmpeg-x86_64-apple-darwin',
    'ffprobe-aarch64-apple-darwin',
    'ffprobe-x86_64-apple-darwin',
    'mpv-aarch64-apple-darwin',
    'mpv-x86_64-apple-darwin',
  ])
  expect(MAC_SIDECAR_NAMES).toEqual(['ffmpeg', 'ffprobe', 'mpv'])
})

test('download script prints both darwin sidecar filenames', () => {
  const script = join(here, '../../scripts/download-mac-sidecars.mjs')
  const output = execFileSync(process.execPath, [script, '--print', 'binaries'], { encoding: 'utf8' })
  for (const name of macSidecarFileNames()) {
    expect(output).toContain(name)
  }
})

test('download script prints pinned https sources for every mac sidecar', () => {
  const script = join(here, '../../scripts/download-mac-sidecars.mjs')
  const env = { ...process.env }
  for (const key of Object.keys(env)) {
    if (
      key.startsWith('PLIX_URL_') ||
      key.startsWith('PLIX_SHA256_') ||
      key.startsWith('PLIX_UNPACK_') ||
      key.startsWith('PLIX_LIB_PREFIX_')
    ) {
      delete env[key]
    }
  }
  const output = execFileSync(process.execPath, [script, '--print-sources'], {
    encoding: 'utf8',
    env,
  })
  expect(output.trim().split(/\r?\n/)).toEqual([
    'ffmpeg-aarch64-apple-darwin https://ffmpeg.martin-riedl.de/download/macos/arm64/1789931890_9.0.2/ffmpeg.zip c8ed4c4e6978a03c485edbfe4e0a5dc2380f8a30bba5150531b31b094492d924 zip:ffmpeg',
    'ffmpeg-x86_64-apple-darwin https://ffmpeg.martin-riedl.de/download/macos/amd64/1789931006_9.0.2/ffmpeg.zip 7c6b4125b191cbf773832dc51f424cf2b6bb7da43007d1e066f95909e47cacd4 zip:ffmpeg',
    'ffprobe-aarch64-apple-darwin https://ffmpeg.martin-riedl.de/download/macos/arm64/1789931890_9.0.2/ffprobe.zip fcbe839537485eaee7a7a8bc5cbc0f90d53617e80943e8a5b2e31cb851197ea6 zip:ffprobe',
    'ffprobe-x86_64-apple-darwin https://ffmpeg.martin-riedl.de/download/macos/amd64/1789931006_9.0.2/ffprobe.zip 2322438ed2f6319a691291b247d09c69dcaa3a982460d1f269a7e1af335cfdfd zip:ffprobe',
    'mpv-aarch64-apple-darwin https://github.com/mpv-player/mpv/releases/download/v0.42.0/mpv-v0.42.0-macos-15-arm.zip be1b8d2445e6880860869c080b8710dee189721f1fa4689840db6a2c10d7be69 zip:mpv.tar.gz tar.gz:mpv.app/Contents/MacOS/mpv lib:mpv.app/Contents/MacOS/lib/',
    'mpv-x86_64-apple-darwin https://github.com/mpv-player/mpv/releases/download/v0.42.0/mpv-v0.42.0-macos-15-intel.zip 2d2f34350ff844b6014c35f21ca142937275e19c0c673150a8564fcd2f3bfa14 zip:mpv.tar.gz tar.gz:mpv.app/Contents/MacOS/mpv lib:mpv.app/Contents/MacOS/lib/',
  ])
})

test('PLIX_URL and PLIX_SHA256 override one mac sidecar source', () => {
  const script = join(here, '../../scripts/download-mac-sidecars.mjs')
  const env = { ...process.env }
  for (const key of Object.keys(env)) {
    if (
      key.startsWith('PLIX_URL_') ||
      key.startsWith('PLIX_SHA256_') ||
      key.startsWith('PLIX_UNPACK_') ||
      key.startsWith('PLIX_LIB_PREFIX_')
    ) {
      delete env[key]
    }
  }
  env.PLIX_URL_FFMPEG_AARCH64_APPLE_DARWIN = 'https://example.test/ffmpeg'
  env.PLIX_SHA256_FFMPEG_AARCH64_APPLE_DARWIN = 'abc123'
  const output = execFileSync(process.execPath, [script, '--print-sources'], {
    encoding: 'utf8',
    env,
  })
  const lines = output.trim().split(/\r?\n/)
  expect(lines[0]).toBe('ffmpeg-aarch64-apple-darwin https://example.test/ffmpeg abc123')
  expect(lines[1]).toContain('https://ffmpeg.martin-riedl.de/download/macos/amd64/1789931006_9.0.2/ffmpeg.zip')
})

const run = promisify(execFile)

test('download script verifies sha256 and writes the sidecar bytes', async () => {
  const script = join(here, '../../scripts/download-mac-sidecars.mjs')
  const bodies = Object.fromEntries(macSidecarFileNames().map((name) => [name, `${name}-bytes`]))
  const server = createServer((req, res) => {
    const body = bodies[req.url?.slice(1) ?? '']
    if (body === undefined) {
      res.statusCode = 404
      res.end()
      return
    }
    res.end(body)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as { port: number }
  const dest = mkdtempSync(join(tmpdir(), 'plix-mac-sidecars-'))
  const sha = (value: string) => createHash('sha256').update(value).digest('hex')
  const env: NodeJS.ProcessEnv = { ...process.env }
  for (const key of Object.keys(env)) {
    if (key.startsWith('PLIX_URL_') || key.startsWith('PLIX_SHA256_') || key.startsWith('PLIX_LIB_PREFIX_')) {
      delete env[key]
    }
  }
  for (const name of macSidecarFileNames()) {
    const stem = name.replaceAll('-', '_').toUpperCase()
    env[`PLIX_URL_${stem}`] = `http://127.0.0.1:${port}/${name}`
    env[`PLIX_SHA256_${stem}`] = sha(bodies[name])
  }
  try {
    await run(process.execPath, [script, dest], { env })
    for (const name of macSidecarFileNames()) {
      expect(readFileSync(join(dest, name), 'utf8')).toBe(bodies[name])
      expectExecutable(join(dest, name))
    }

    const mismatched = 'mpv-x86_64-apple-darwin'
    rmSync(join(dest, mismatched))
    env.PLIX_SHA256_MPV_X86_64_APPLE_DARWIN = sha('something-else')
    await expect(run(process.execPath, [script, dest], { env })).rejects.toThrow()
    expect(existsSync(join(dest, mismatched))).toBe(false)
    expect(existsSync(join(dest, `${mismatched}.part`))).toBe(false)
  } finally {
    server.close()
    rmSync(dest, { recursive: true, force: true })
  }
})

test('download script extracts hashed archive entries into the sidecar names', async () => {
  const script = join(here, '../../scripts/download-mac-sidecars.mjs')
  const root = mkdtempSync(join(tmpdir(), 'plix-mac-sidecars-pack-'))
  const ffmpegZip = storedZip('ffmpeg', Buffer.from('ffmpeg-bytes'))

  const mpvBin = join(root, 'mpv-pack', 'mpv.app', 'Contents', 'MacOS')
  mkdirSync(join(mpvBin, 'lib'), { recursive: true })
  writeFileSync(join(mpvBin, 'mpv'), 'mpv-bytes')
  writeFileSync(join(mpvBin, 'lib', 'libfake.dylib'), 'dylib-bytes')
  const mpvTar = join(root, 'mpv.tar.gz')
  execFileSync('tar', ['-czf', mpvTar, '-C', join(root, 'mpv-pack'), 'mpv.app'])
  const mpvZip = storedZip('mpv.tar.gz', readFileSync(mpvTar))

  const files: Record<string, Buffer> = {
    'ffmpeg-aarch64-apple-darwin': ffmpegZip,
    'mpv-aarch64-apple-darwin': mpvZip,
  }
  const plain = macSidecarFileNames().filter((name) => files[name] === undefined)
  for (const name of plain) files[name] = Buffer.from(`${name}-bytes`)

  const server = createServer((req, res) => {
    const body = files[req.url?.slice(1) ?? '']
    if (body === undefined) {
      res.statusCode = 404
      res.end()
      return
    }
    res.end(body)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as { port: number }
  const dest = mkdtempSync(join(tmpdir(), 'plix-mac-sidecars-unpack-'))
  const sha = (value: Buffer) => createHash('sha256').update(value).digest('hex')
  const env: NodeJS.ProcessEnv = { ...process.env }
  for (const key of Object.keys(env)) {
    if (
      key.startsWith('PLIX_URL_') ||
      key.startsWith('PLIX_SHA256_') ||
      key.startsWith('PLIX_UNPACK_') ||
      key.startsWith('PLIX_LIB_PREFIX_')
    ) {
      delete env[key]
    }
  }
  for (const name of macSidecarFileNames()) {
    const stem = name.replaceAll('-', '_').toUpperCase()
    env[`PLIX_URL_${stem}`] = `http://127.0.0.1:${port}/${name}`
    env[`PLIX_SHA256_${stem}`] = sha(files[name])
  }
  env.PLIX_UNPACK_FFMPEG_AARCH64_APPLE_DARWIN = 'zip:ffmpeg'
  env.PLIX_UNPACK_MPV_AARCH64_APPLE_DARWIN = 'zip:mpv.tar.gz tar.gz:mpv.app/Contents/MacOS/mpv'
  env.PLIX_LIB_PREFIX_MPV_AARCH64_APPLE_DARWIN = 'mpv.app/Contents/MacOS/lib/'
  try {
    await run(process.execPath, [script, dest], { env })
    expect(readFileSync(join(dest, 'ffmpeg-aarch64-apple-darwin'), 'utf8')).toBe('ffmpeg-bytes')
    expect(readFileSync(join(dest, 'mpv-aarch64-apple-darwin'), 'utf8')).toBe('mpv-bytes')
    expect(readFileSync(join(dest, 'lib-aarch64-apple-darwin', 'libfake.dylib'), 'utf8')).toBe(
      'dylib-bytes',
    )
    expect(readFileSync(join(dest, 'ffprobe-aarch64-apple-darwin'), 'utf8')).toBe(
      'ffprobe-aarch64-apple-darwin-bytes',
    )
    for (const name of macSidecarFileNames()) expectExecutable(join(dest, name))
  } finally {
    server.close()
    rmSync(dest, { recursive: true, force: true })
    rmSync(root, { recursive: true, force: true })
  }
})

test('macOS config lists media-server and playback sidecars', () => {
  expect(macConf.bundle.externalBin).toEqual([
    'binaries/media-server',
    'binaries/ffmpeg',
    'binaries/ffprobe',
    'binaries/mpv',
  ])
  expect(macConf.bundle.macOS.files).toEqual({ 'MacOS/lib': 'binaries/lib' })
  expect(existsSync(join(tauriDir, 'licenses/GPL-3.0.txt'))).toBe(true)
})

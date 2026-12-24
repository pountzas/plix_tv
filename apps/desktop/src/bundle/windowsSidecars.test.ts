import { execFile, execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { crc32 } from 'node:zlib'
import { promisify } from 'node:util'
/* eslint-disable @typescript-eslint/no-dynamic-delete, @typescript-eslint/no-unnecessary-condition -- process.env cleanup in integration tests */
import { expect, test } from 'vitest'
import { WINDOWS_SIDECAR_NAMES, windowsSidecarFileNames } from './windowsSidecars'

/** Mirrors `FFMPEG_ROOT` in `scripts/download-windows-sidecars.mjs` (test-only). */
const FFMPEG_ROOT = 'ffmpeg-N-129944-ge061d2c014-win64-lgpl'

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

function makeTwoEntryZip(entries: readonly (readonly [string, Buffer])[]): Buffer {
  const localParts: Buffer[] = []
  const centralParts: Buffer[] = []
  let offset = 0
  for (const [name, data] of entries) {
    const n = Buffer.from(name)
    const crc = crc32(data)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(data.length, 18)
    local.writeUInt32LE(data.length, 22)
    local.writeUInt16LE(n.length, 26)
    localParts.push(local, n, data)
    const localSize = 30 + n.length + data.length
    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(20, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt32LE(crc, 16)
    central.writeUInt32LE(data.length, 20)
    central.writeUInt32LE(data.length, 24)
    central.writeUInt16LE(n.length, 28)
    central.writeUInt32LE(offset, 42)
    centralParts.push(central, n)
    offset += localSize
  }
  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(entries.length, 8)
  end.writeUInt16LE(entries.length, 10)
  end.writeUInt32LE(centralSize, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...localParts, ...centralParts, end])
}

const here = dirname(fileURLToPath(import.meta.url))
const tauriDir = join(here, '../../src-tauri')
const baseConf = JSON.parse(readFileSync(join(tauriDir, 'tauri.conf.json'), 'utf8')) as {
  bundle: { externalBin: string[]; resources: string[] }
}

test('windows bundle lists media-server, ffmpeg, ffprobe, and mpv', () => {
  expect(baseConf.bundle.externalBin).toEqual([
    'binaries/media-server',
    'binaries/ffmpeg',
    'binaries/ffprobe',
    'binaries/mpv',
  ])
  expect(baseConf.bundle.resources).toEqual(['licenses/', 'bundled-updates/'])
  expect(existsSync(join(tauriDir, 'licenses/LGPL-2.1.txt'))).toBe(true)
  expect(existsSync(join(tauriDir, 'licenses/GPL-2.0.txt'))).toBe(true)
  expect(existsSync(join(tauriDir, 'licenses/SOURCES.md'))).toBe(true)
})

test('windows sidecar filenames use the msvc target triple', () => {
  expect(windowsSidecarFileNames()).toEqual([
    'ffmpeg-x86_64-pc-windows-msvc.exe',
    'ffprobe-x86_64-pc-windows-msvc.exe',
    'mpv-x86_64-pc-windows-msvc.exe',
  ])
  expect(WINDOWS_SIDECAR_NAMES).toEqual(['ffmpeg', 'ffprobe', 'mpv'])
})

test('download script prints the windows sidecar filenames', () => {
  const script = join(here, '../../scripts/download-windows-sidecars.mjs')
  const output = execFileSync(process.execPath, [script, '--print', 'binaries'], {
    encoding: 'utf8',
  })
  expect(output).toContain(join('binaries', 'ffmpeg-x86_64-pc-windows-msvc.exe'))
  expect(output).toContain(join('binaries', 'ffprobe-x86_64-pc-windows-msvc.exe'))
  expect(output).toContain(join('binaries', 'mpv-x86_64-pc-windows-msvc.exe'))
})

test('download script prints pinned archive sources', () => {
  const script = join(here, '../../scripts/download-windows-sidecars.mjs')
  const env = { ...process.env }
  for (const key of Object.keys(env)) {
    if (key.startsWith('PLIX_URL_WINDOWS_') || key.startsWith('PLIX_SHA256_WINDOWS_')) {
      delete env[key]
    }
  }
  const output = execFileSync(process.execPath, [script, '--print-sources'], {
    encoding: 'utf8',
    env,
  })
  expect(output).toContain(
    'ffmpeg https://github.com/pountzas/plix_tv/releases/download/sidecars-windows-ffmpeg-N-129944/ffmpeg-N-129944-ge061d2c014-win64-lgpl.zip a8781eb5108791f596b086d2f8a7a0fb3fee176952f64d64b383c4bd72c8f1c4',
  )
  expect(output).toContain('ffmpeg:zip:ffmpeg-N-129944-ge061d2c014-win64-lgpl/bin/ffmpeg.exe exe:b11c175da7d8e03f73b6fab8a2f346417ea2eed8bc01f690300b576302832e20')
  expect(output).toContain('ffprobe:zip:ffmpeg-N-129944-ge061d2c014-win64-lgpl/bin/ffprobe.exe exe:ef3a552654b5341dd843989cd61599e4aa7a1981e1545f988a42a1f767d43868')
  expect(output).toContain(
    'mpv https://github.com/shinchiro/mpv-winbuild-cmake/releases/download/20261111/mpv-x86_64-20261111-git-bcde6b93cc.7z f259b5fd4b5c395617c948a4fadcdf55bba1c5282fb7c13e88626b3f71072baf',
  )
  expect(output).toContain('mpv:7z:mpv.exe exe:3ea89fe7a4284b25dff3c72e1bde83e27324c90cfc4a074fe679293d19ee7c85')
})

test('download script copies local exes onto the tauri sidecar names', () => {
  const script = join(here, '../../scripts/download-windows-sidecars.mjs')
  const root = mkdtempSync(join(tmpdir(), 'plix-win-sidecars-'))
  const source = join(root, 'source')
  const dest = join(root, 'dest')
  try {
    mkdirSync(source)
    writeFileSync(join(source, 'ffmpeg.exe'), 'ffmpeg-bytes')
    writeFileSync(join(source, 'ffprobe.exe'), 'ffprobe-bytes')
    writeFileSync(join(source, 'mpv.exe'), 'mpv-bytes')
    execFileSync(process.execPath, [script, '--from', source, dest], { encoding: 'utf8' })
    expect(readFileSync(join(dest, 'ffmpeg-x86_64-pc-windows-msvc.exe'), 'utf8')).toBe('ffmpeg-bytes')
    expect(readFileSync(join(dest, 'ffprobe-x86_64-pc-windows-msvc.exe'), 'utf8')).toBe(
      'ffprobe-bytes',
    )
    expect(readFileSync(join(dest, 'mpv-x86_64-pc-windows-msvc.exe'), 'utf8')).toBe('mpv-bytes')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('PLIX_URL_WINDOWS and PLIX_SHA256_WINDOWS override one archive source', () => {
  const script = join(here, '../../scripts/download-windows-sidecars.mjs')
  const env = { ...process.env }
  for (const key of Object.keys(env)) {
    if (key.startsWith('PLIX_URL_WINDOWS_') || key.startsWith('PLIX_SHA256_WINDOWS_')) {
      delete env[key]
    }
  }
  env.PLIX_URL_WINDOWS_FFMPEG_ARCHIVE = 'https://example.test/ffmpeg.zip'
  env.PLIX_SHA256_WINDOWS_FFMPEG_ARCHIVE = 'abc123'
  const output = execFileSync(process.execPath, [script, '--print-sources'], {
    encoding: 'utf8',
    env,
  })
  const lines = output.trim().split(/\r?\n/)
  expect(lines[0]).toContain('https://example.test/ffmpeg.zip abc123')
  expect(lines[1]).toContain('https://github.com/shinchiro/mpv-winbuild-cmake/releases/download/20261111/')
})

const run = promisify(execFile)

test('download script verifies archive and exe sha256 and writes the tauri sidecar names', async () => {
  const script = join(here, '../../scripts/download-windows-sidecars.mjs')
  const ffmpegRoot = FFMPEG_ROOT
  // Build a minimal zip with both ffmpeg and ffprobe entries.
  const ffmpegBytes = Buffer.from('ffmpeg-bytes')
  const ffprobeBytes = Buffer.from('ffprobe-bytes')
  const combinedFfmpegZip = makeTwoEntryZip([
    [`${ffmpegRoot}/bin/ffmpeg.exe`, ffmpegBytes],
    [`${ffmpegRoot}/bin/ffprobe.exe`, ffprobeBytes],
  ])
  const mpvZip = storedZip('mpv.exe', Buffer.from('mpv-bytes'))

  const bodies: Record<string, Buffer> = {
    ffmpeg: combinedFfmpegZip,
    mpv: mpvZip,
  }
  const server = createServer((req, res) => {
    const id = req.url?.slice(1) ?? ''
    const body = bodies[id]
    if (body === undefined) {
      res.statusCode = 404
      res.end()
      return
    }
    res.end(body)
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as { port: number }
  const dest = mkdtempSync(join(tmpdir(), 'plix-win-sidecars-dl-'))
  const sha = (value: Buffer) => createHash('sha256').update(value).digest('hex')
  const env: NodeJS.ProcessEnv = { ...process.env }
  for (const key of Object.keys(env)) {
    if (
      key.startsWith('PLIX_URL_WINDOWS_') ||
      key.startsWith('PLIX_SHA256_WINDOWS_') ||
      key.startsWith('PLIX_UNPACK_') ||
      key.startsWith('PLIX_EXE_SHA256_')
    ) {
      delete env[key]
    }
  }
  env.PLIX_URL_WINDOWS_FFMPEG_ARCHIVE = `http://127.0.0.1:${port}/ffmpeg`
  env.PLIX_SHA256_WINDOWS_FFMPEG_ARCHIVE = sha(combinedFfmpegZip)
  env.PLIX_URL_WINDOWS_MPV_ARCHIVE = `http://127.0.0.1:${port}/mpv`
  env.PLIX_SHA256_WINDOWS_MPV_ARCHIVE = sha(mpvZip)
  env.PLIX_EXE_SHA256_FFMPEG_X86_64_PC_WINDOWS_MSVC = sha(ffmpegBytes)
  env.PLIX_EXE_SHA256_FFPROBE_X86_64_PC_WINDOWS_MSVC = sha(ffprobeBytes)
  env.PLIX_EXE_SHA256_MPV_X86_64_PC_WINDOWS_MSVC = sha(Buffer.from('mpv-bytes'))
  env.PLIX_UNPACK_MPV_X86_64_PC_WINDOWS_MSVC = 'zip:mpv.exe'
  try {
    await run(process.execPath, [script, dest], { env })
    expect(readFileSync(join(dest, 'ffmpeg-x86_64-pc-windows-msvc.exe'), 'utf8')).toBe('ffmpeg-bytes')
    expect(readFileSync(join(dest, 'ffprobe-x86_64-pc-windows-msvc.exe'), 'utf8')).toBe(
      'ffprobe-bytes',
    )
    expect(readFileSync(join(dest, 'mpv-x86_64-pc-windows-msvc.exe'), 'utf8')).toBe('mpv-bytes')

    rmSync(join(dest, 'mpv-x86_64-pc-windows-msvc.exe'))
    env.PLIX_SHA256_WINDOWS_MPV_ARCHIVE = sha(Buffer.from('something-else'))
    await expect(run(process.execPath, [script, dest], { env })).rejects.toThrow()
    expect(existsSync(join(dest, 'mpv-x86_64-pc-windows-msvc.exe'))).toBe(false)
    expect(existsSync(join(dest, 'mpv.archive.part'))).toBe(false)
  } finally {
    server.close()
    rmSync(dest, { recursive: true, force: true })
  }
})

test('download script fails on ffmpeg archive 404 without staging sidecars', async () => {
  const script = join(here, '../../scripts/download-windows-sidecars.mjs')
  const server = createServer((_req, res) => {
    res.statusCode = 404
    res.end()
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as { port: number }
  const dest = mkdtempSync(join(tmpdir(), 'plix-win-sidecars-ffmpeg-404-'))
  const env: NodeJS.ProcessEnv = { ...process.env }
  for (const key of Object.keys(env)) {
    if (key.startsWith('PLIX_URL_WINDOWS_') || key.startsWith('PLIX_SHA256_WINDOWS_')) {
      delete env[key]
    }
  }
  env.PLIX_URL_WINDOWS_FFMPEG_ARCHIVE = `http://127.0.0.1:${port}/missing-ffmpeg.zip`
  env.PLIX_SHA256_WINDOWS_FFMPEG_ARCHIVE = 'a8781eb5108791f596b086d2f8a7a0fb3fee176952f64d64b383c4bd72c8f1c4'
  try {
    await expect(run(process.execPath, [script, dest], { env })).rejects.toMatchObject({
      stderr: expect.stringMatching(
        /ffmpeg archive download failed \(HTTP 404\):.*apps\/desktop\/src-tauri\/binaries\/README\.md/,
      ),
    })
    for (const name of windowsSidecarFileNames()) {
      expect(existsSync(join(dest, name))).toBe(false)
    }
    expect(existsSync(join(dest, 'ffmpeg.archive.part'))).toBe(false)
  } finally {
    server.close()
    rmSync(dest, { recursive: true, force: true })
  }
})

test('download script rejects a wrong exe sha256 without staging sidecars', async () => {
  const script = join(here, '../../scripts/download-windows-sidecars.mjs')
  const ffmpegRoot = FFMPEG_ROOT
  const ffmpegBytes = Buffer.from('ffmpeg-bytes')
  const ffprobeBytes = Buffer.from('ffprobe-bytes')
  const combinedFfmpegZip = makeTwoEntryZip([
    [`${ffmpegRoot}/bin/ffmpeg.exe`, ffmpegBytes],
    [`${ffmpegRoot}/bin/ffprobe.exe`, ffprobeBytes],
  ])
  const server = createServer((req, res) => {
    if (req.url === '/ffmpeg') {
      res.end(combinedFfmpegZip)
      return
    }
    res.statusCode = 404
    res.end()
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as { port: number }
  const dest = mkdtempSync(join(tmpdir(), 'plix-win-sidecars-exe-sha-'))
  const sha = (value: Buffer) => createHash('sha256').update(value).digest('hex')
  const env: NodeJS.ProcessEnv = { ...process.env }
  for (const key of Object.keys(env)) {
    if (
      key.startsWith('PLIX_URL_WINDOWS_') ||
      key.startsWith('PLIX_SHA256_WINDOWS_') ||
      key.startsWith('PLIX_EXE_SHA256_') ||
      key.startsWith('PLIX_UNPACK_')
    ) {
      delete env[key]
    }
  }
  env.PLIX_URL_WINDOWS_FFMPEG_ARCHIVE = `http://127.0.0.1:${port}/ffmpeg`
  env.PLIX_SHA256_WINDOWS_FFMPEG_ARCHIVE = sha(combinedFfmpegZip)
  env.PLIX_URL_WINDOWS_MPV_ARCHIVE = 'http://127.0.0.1:9/unused'
  env.PLIX_SHA256_WINDOWS_MPV_ARCHIVE = sha(Buffer.from('unused'))
  env.PLIX_EXE_SHA256_FFMPEG_X86_64_PC_WINDOWS_MSVC = 'deadbeef'
  env.PLIX_EXE_SHA256_FFPROBE_X86_64_PC_WINDOWS_MSVC = sha(ffprobeBytes)
  try {
    await expect(run(process.execPath, [script, dest], { env })).rejects.toThrow(/exe sha256 mismatch/i)
    for (const name of windowsSidecarFileNames()) {
      expect(existsSync(join(dest, name))).toBe(false)
    }
    expect(existsSync(join(dest, 'ffmpeg.archive.part'))).toBe(false)
  } finally {
    server.close()
    rmSync(dest, { recursive: true, force: true })
  }
})

test('linux bundle keeps media-server only', () => {
  const linuxConf = JSON.parse(readFileSync(join(tauriDir, 'tauri.linux.conf.json'), 'utf8')) as {
    bundle: { externalBin: string[] }
  }
  expect(linuxConf.bundle.externalBin).toEqual(['binaries/media-server'])
})
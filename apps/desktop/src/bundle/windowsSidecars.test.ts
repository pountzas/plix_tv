import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'
import { WINDOWS_SIDECAR_NAMES, windowsSidecarFileNames } from './windowsSidecars'

const here = dirname(fileURLToPath(import.meta.url))
const tauriDir = join(here, '../../src-tauri')
const baseConf = JSON.parse(readFileSync(join(tauriDir, 'tauri.conf.json'), 'utf8')) as {
  bundle: { externalBin: string[] }
}

test('windows bundle lists media-server, ffmpeg, ffprobe, and mpv', () => {
  expect(baseConf.bundle.externalBin).toEqual([
    'binaries/media-server',
    'binaries/ffmpeg',
    'binaries/ffprobe',
    'binaries/mpv',
  ])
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

test('download script fails when a sidecar URL is unset', () => {
  const script = join(here, '../../scripts/download-windows-sidecars.mjs')
  const dest = mkdtempSync(join(tmpdir(), 'plix-win-sidecars-url-'))
  try {
    const env = { ...process.env }
    for (const key of Object.keys(env)) {
      if (key.startsWith('PLIX_URL_')) delete env[key]
    }
    execFileSync(process.execPath, [script, dest], { encoding: 'utf8', env })
    expect.fail('download should exit when PLIX_URL_* is unset')
  } catch (error) {
    const stderr = error instanceof Error && 'stderr' in error ? String(error.stderr) : ''
    expect(stderr).toContain('PLIX_URL_FFMPEG_X86_64_PC_WINDOWS_MSVC')
  } finally {
    rmSync(dest, { recursive: true, force: true })
  }
})

test('linux bundle keeps media-server only', () => {
  const linuxConf = JSON.parse(readFileSync(join(tauriDir, 'tauri.linux.conf.json'), 'utf8')) as {
    bundle: { externalBin: string[] }
  }
  expect(linuxConf.bundle.externalBin).toEqual(['binaries/media-server'])
})

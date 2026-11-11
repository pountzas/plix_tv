import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { expect, test } from 'vitest'
import { MAC_SIDECAR_NAMES, macSidecarFileNames } from './macSidecars'

const here = dirname(fileURLToPath(import.meta.url))
const tauriDir = join(here, '../../src-tauri')
const baseConf = JSON.parse(readFileSync(join(tauriDir, 'tauri.conf.json'), 'utf8')) as {
  bundle: { externalBin: string[] }
}
const macConf = JSON.parse(readFileSync(join(tauriDir, 'tauri.macos.conf.json'), 'utf8')) as {
  bundle: { externalBin: string[] }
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

test('macOS config replaces externalBin with playback sidecars; Windows config does not', () => {
  expect(baseConf.bundle.externalBin).toEqual(['binaries/media-server'])
  expect(macConf.bundle.externalBin).toEqual([
    'binaries/media-server',
    'binaries/ffmpeg',
    'binaries/ffprobe',
    'binaries/mpv',
  ])
})

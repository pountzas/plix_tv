import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'
import { MAC_SIDECAR_NAMES, macSidecarFileNames } from './macSidecars'

const tauriConf = JSON.parse(
  readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), '../../src-tauri/tauri.conf.json'),
    'utf8',
  ),
) as { bundle: { externalBin: string[] } }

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

test('tauri externalBin lists the mac playback sidecars without a target suffix', () => {
  expect(tauriConf.bundle.externalBin).toEqual(
    expect.arrayContaining(['binaries/ffmpeg', 'binaries/ffprobe', 'binaries/mpv', 'binaries/media-server']),
  )
})

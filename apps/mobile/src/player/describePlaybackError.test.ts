import { expect, test } from 'vitest'
import { describePlaybackError } from './describePlaybackError'

test('file_not_found shows missing file copy and Back to library action', () => {
  const view = describePlaybackError('file_not_found', { serverName: 'NIKOS-PC' })
  expect(view.kind).toBe('file_not_found')
  expect(view.title).toBe("This file isn't on the PC anymore")
  expect(view.body).toContain('Rescan the library on your PC')
  expect(view.actionLabel).toBe('Back to library')
})

test('unsupported codec reasons show conversion copy and OK', () => {
  for (const reason of [
    'unsupported-codec',
    'audio_codec_unsupported',
    'no_video_codec',
  ]) {
    const view = describePlaybackError(reason)
    expect(view.kind).toBe('unsupported_codec')
    expect(view.title).toMatch(/needs conversion/i)
    expect(view.body).toMatch(/later update/i)
    expect(view.actionLabel).toBe('OK')
  }
})

test('network reason includes server name and Retry', () => {
  const view = describePlaybackError('network', { serverName: 'NIKOS-PC' })
  expect(view.kind).toBe('network')
  expect(view.title).toContain('NIKOS-PC')
  expect(view.body).toMatch(/Plix TV is running in the tray/i)
  expect(view.body).toMatch(/same Wi-Fi/i)
  expect(view.actionLabel).toBe('Retry')
})

test('unknown reason shows generic title and includes the reason code', () => {
  const view = describePlaybackError('missing_url', { serverName: 'NIKOS-PC' })
  expect(view.kind).toBe('unknown')
  expect(view.title).toMatch(/can't play/i)
  expect(view.body).toContain('missing_url')
})

test('device parental block shows short not-available copy', () => {
  const view = describePlaybackError('device_parental_blocked')
  expect(view.kind).toBe('parental_blocked')
  expect(view.title).toMatch(/not available on this device/i)
  expect(view.body.length).toBeGreaterThan(10)
})
import { expect, test } from 'vitest'
import {
  formatPlaybackDetails,
  formatPlaybackModeLabel,
  formatVideoResolutionLabel,
} from './playbackMeta'

test('formatPlaybackModeLabel maps direct_play', () => {
  expect(formatPlaybackModeLabel('direct_play')).toBe('Direct play')
})

test('formatVideoResolutionLabel maps common heights', () => {
  expect(formatVideoResolutionLabel(1080)).toBe('1080p')
  expect(formatVideoResolutionLabel(720)).toBe('720p')
  expect(formatVideoResolutionLabel(null)).toBeNull()
})

test('formatPlaybackDetails joins mode and resolution', () => {
  expect(
    formatPlaybackDetails({ mode: 'direct_play', videoHeight: 1080 }),
  ).toBe('Direct play · 1080p')
})
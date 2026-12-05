import { describe, expect, it } from 'vitest'
import {
  formatPlaybackModeLabel,
  formatPlayerTitleLine,
  formatVideoResolutionLabel,
} from './playbackMeta'

describe('formatVideoResolutionLabel', () => {
  it('maps common heights', () => {
    expect(formatVideoResolutionLabel(1080)).toBe('1080p')
    expect(formatVideoResolutionLabel(720)).toBe('720p')
    expect(formatVideoResolutionLabel(null)).toBeNull()
  })
})

describe('formatPlaybackModeLabel', () => {
  it('maps playback modes', () => {
    expect(formatPlaybackModeLabel('direct_play')).toBe('Direct play')
    expect(formatPlaybackModeLabel('transcode')).toBe('Transcoding')
  })
})

describe('formatPlayerTitleLine', () => {
  it('joins title, year, mode, and resolution', () => {
    expect(
      formatPlayerTitleLine({
        title: 'Heat',
        year: 1995,
        mode: 'direct_play',
        videoHeight: 1080,
      }),
    ).toBe('Heat · 1995 · Direct play · 1080p')
  })
})
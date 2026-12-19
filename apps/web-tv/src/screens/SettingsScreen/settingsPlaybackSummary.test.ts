import { describe, expect, test } from 'vitest'
import { formatPlaybackCapabilitiesSummary } from './settingsPlaybackSummary'

describe('formatPlaybackCapabilitiesSummary', () => {
  test('joins detected codec lists', () => {
    expect(
      formatPlaybackCapabilitiesSummary({
        video: ['h264', 'hevc'],
        audio: ['aac', 'ac3'],
        containers: ['mp4', 'mpegts'],
      }),
    ).toBe('Video: h264, hevc · Audio: aac, ac3 · Containers: mp4, mpegts')
  })
})
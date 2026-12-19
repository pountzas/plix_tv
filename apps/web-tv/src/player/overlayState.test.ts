import { describe, expect, test } from 'vitest'
import {
  buildPlayerHeader,
  clampSeekPosition,
  formatPlayerTimestamp,
  playbackModeJsonFromStreamUrl,
  playbackModeLabel,
  reduceOverlayVisibility,
} from './overlayState'

describe('overlayState', () => {
  test('clampSeekStaysWithinZeroAndDuration', () => {
    expect(clampSeekPosition(15_000, -10_000, 33_000)).toBe(5_000)
    expect(clampSeekPosition(3_000, -10_000, 33_000)).toBe(0)
    expect(clampSeekPosition(28_000, 10_000, 33_000)).toBe(33_000)
  })

  test('clampSeekAllowsForwardWhenDurationUnknown', () => {
    expect(clampSeekPosition(40_000, 10_000, 0)).toBe(50_000)
  })

  test('overlay visibility reduce', () => {
    let state = reduceOverlayVisibility({ visible: false }, { kind: 'show' })
    expect(state.visible).toBe(true)
    state = reduceOverlayVisibility(state, { kind: 'hide' })
    expect(state.visible).toBe(false)
    state = reduceOverlayVisibility({ visible: false }, { kind: 'userInteraction' })
    expect(state.visible).toBe(true)
  })

  test('formatPlayerTimestamp', () => {
    expect(formatPlayerTimestamp(5_000)).toBe('0:05')
    expect(formatPlayerTimestamp(21 * 60_000 + 34_000)).toBe('21:34')
    expect(formatPlayerTimestamp(3_900_000)).toBe('1:05:00')
  })

  test('playbackModeLabel', () => {
    expect(playbackModeLabel('direct_play')).toBe('Direct play')
    expect(playbackModeLabel('transcode')).toBe('Transcode')
    expect(playbackModeLabel('remux')).toBe('Remux')
  })

  test('buildPlayerHeader joins title and mode', () => {
    expect(buildPlayerHeader('Movie', 'Direct play')).toBe('Movie · Direct play')
    expect(buildPlayerHeader('Play on TV', 'Transcode')).toBe('Play on TV · Transcode')
  })

  test('playbackModeJsonFromStreamUrl', () => {
    expect(
      playbackModeJsonFromStreamUrl(
        'http://10.0.0.8:32400/transcode/s1/master.m3u8',
      ),
    ).toBe('transcode')
    expect(playbackModeJsonFromStreamUrl('http://10.0.0.8:32400/stream/abc')).toBe(
      'direct_play',
    )
  })
})
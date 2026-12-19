import { describe, expect, test } from 'vitest'
import {
  absolutePlaybackUrl,
  parseDeviceEventPayload,
  shouldIgnoreStop,
} from './deviceEvents'

describe('deviceEvents', () => {
  test('parseDeviceEventPayload handles play pause seek stop', () => {
    expect(
      parseDeviceEventPayload({
        type: 'Play',
        sessionId: 's1',
        url: '/stream/a',
        startPositionMs: 2500,
      }),
    ).toEqual({
      type: 'Play',
      sessionId: 's1',
      url: '/stream/a',
      startPositionMs: 2500,
    })
    expect(parseDeviceEventPayload({ type: 'Pause' })).toEqual({ type: 'Pause' })
    expect(parseDeviceEventPayload({ type: 'Resume' })).toEqual({ type: 'Resume' })
    expect(parseDeviceEventPayload({ type: 'Seek', positionMs: 1000 })).toEqual({
      type: 'Seek',
      positionMs: 1000,
    })
    expect(parseDeviceEventPayload({ type: 'Stop', sessionId: 's1' })).toEqual({
      type: 'Stop',
      sessionId: 's1',
    })
    expect(parseDeviceEventPayload({ type: 'Stop' })).toEqual({ type: 'Stop' })
    expect(parseDeviceEventPayload({ type: 'Play' })).toBeNull()
  })

  test('absolutePlaybackUrl resolves relative cast urls', () => {
    expect(absolutePlaybackUrl('https://host:32400', '/stream/x')).toBe(
      'https://host:32400/stream/x',
    )
  })

  test('stale stop is ignored when session ids differ', () => {
    expect(shouldIgnoreStop('sess-b', 'sess-a')).toBe(true)
    expect(shouldIgnoreStop('sess-b', 'sess-b')).toBe(false)
    expect(shouldIgnoreStop('sess-b', undefined)).toBe(false)
  })
})
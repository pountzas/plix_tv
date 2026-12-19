import { describe, expect, test } from 'vitest'
import { mapPlaybackSession, resolvePlaybackUrl } from './sessionMapper'

describe('sessionMapper', () => {
  test('resolvePlaybackUrl joins relative paths', () => {
    const base = 'https://192.168.1.5:32400'
    expect(resolvePlaybackUrl(base, '/stream/abc')).toBe(
      'https://192.168.1.5:32400/stream/abc',
    )
    expect(resolvePlaybackUrl(`${base}/`, 'stream/abc')).toBe(
      'https://192.168.1.5:32400/stream/abc',
    )
    expect(resolvePlaybackUrl(base, 'https://cdn.example/v.mp4')).toBe(
      'https://cdn.example/v.mp4',
    )
  })

  test('mapPlaybackSession covers all modes', () => {
    const base = 'https://192.168.1.5:32400'
    expect(
      mapPlaybackSession('direct_play', '/stream/a', null, base),
    ).toEqual({
      kind: 'direct_play',
      url: 'https://192.168.1.5:32400/stream/a',
    })
    expect(
      mapPlaybackSession('transcode', '/transcode/s1/master.m3u8', null, base),
    ).toEqual({
      kind: 'hls',
      url: 'https://192.168.1.5:32400/transcode/s1/master.m3u8',
    })
    expect(mapPlaybackSession('remux', '/stream/b.m3u8', null, base)).toEqual({
      kind: 'hls',
      url: 'https://192.168.1.5:32400/stream/b.m3u8',
    })
    expect(
      mapPlaybackSession('unavailable', null, 'file_not_found', base),
    ).toEqual({
      kind: 'unavailable',
      reason: 'file_not_found',
    })
  })
})
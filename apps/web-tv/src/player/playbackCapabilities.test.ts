import { describe, expect, test } from 'vitest'
import { clientCapabilitiesForPlayback } from './playbackCapabilities'

describe('playbackCapabilities', () => {
  test('includes hevc when detector reports support', () => {
    const caps = clientCapabilitiesForPlayback({
      platformHints: { hevc: true, ac3: true },
    })
    expect(caps.video).toContain('hevc')
    expect(caps.audio).toContain('ac3')
    expect(caps.containers).toEqual(expect.arrayContaining(['mp4', 'mpegts']))
  })

  test('omits hevc without platform hints', () => {
    const caps = clientCapabilitiesForPlayback({})
    expect(caps.video).toEqual(['h264'])
    expect(caps.audio).toEqual(['aac'])
  })
})
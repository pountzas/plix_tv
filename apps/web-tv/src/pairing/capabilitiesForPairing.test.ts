import { describe, expect, test } from 'vitest'
import { detectCapabilities } from '../capabilities/detect'
import { capabilitiesForPairing } from './capabilitiesForPairing'

describe('capabilitiesForPairing', () => {
  test('maps h264-only detector output', () => {
    const report = detectCapabilities({})
    expect(capabilitiesForPairing(report)).toEqual({
      video: ['h264'],
      audio: ['aac'],
      containers: ['mp4', 'mpegts'],
    })
  })

  test('includes hevc and ac3 when detected', () => {
    const report = detectCapabilities({
      platformHints: { hevc: true, ac3: true, eac3: true },
    })
    expect(capabilitiesForPairing(report).video).toContain('hevc')
    expect(capabilitiesForPairing(report).audio).toEqual(['aac', 'ac3', 'eac3'])
  })
})
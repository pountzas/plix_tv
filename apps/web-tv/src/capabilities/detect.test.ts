import { describe, expect, test } from 'vitest'
import { detectCapabilities } from './detect'

describe('detectCapabilities', () => {
  test('always includes baseline codecs and containers', () => {
    const report = detectCapabilities({})
    expect(report.video).toEqual(['h264'])
    expect(report.audio).toEqual(['aac'])
    expect(report.containers).toEqual(['mp4', 'mpegts'])
  })

  test('adds hevc when hvc1 probe is probably', () => {
    const report = detectCapabilities({
      canPlayType: (mime) =>
        mime.includes('hvc1') ? 'probably' : '',
    })
    expect(report.video).toContain('hevc')
  })

  test('adds ac3 and eac3 from isTypeSupported', () => {
    const report = detectCapabilities({
      isTypeSupported: (mime) =>
        mime.includes('ac-3') || mime.includes('ec-3'),
    })
    expect(report.audio).toEqual(['aac', 'ac3', 'eac3'])
  })

  test('respects platform hints when detectors are missing', () => {
    const report = detectCapabilities({
      platformHints: { hevc: true, ac3: true, eac3: false },
    })
    expect(report.video).toEqual(['h264', 'hevc'])
    expect(report.audio).toEqual(['aac', 'ac3'])
  })

  test('never adds mkv', () => {
    const report = detectCapabilities({
      platformHints: { hevc: true, ac3: true, eac3: true },
    })
    expect(report.containers).not.toContain('mkv')
  })
})
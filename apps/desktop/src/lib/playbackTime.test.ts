import { describe, expect, it } from 'vitest'
import { formatPlaybackClockMs, formatPlaybackRange } from './playbackTime'

describe('formatPlaybackClockMs', () => {
  it('renders H:MM:SS for long content', () => {
    expect(formatPlaybackClockMs(3_912_000)).toBe('1:05:12')
    expect(formatPlaybackClockMs(6_312_000)).toBe('1:45:12')
  })

  it('omits hours under one hour', () => {
    expect(formatPlaybackClockMs(125_000)).toBe('2:05')
  })
})

describe('formatPlaybackRange', () => {
  it('shows elapsed and remaining clocks', () => {
    expect(formatPlaybackRange(6_312_000, 10_200_000)).toBe(
      '1:45:12 / -1:04:48',
    )
  })
})
import { expect, test } from 'vitest'
import {
  formatPlaybackClockMs,
  formatPlaybackRange,
  formatRemainingClockMs,
} from './playbackTime'

test('formatPlaybackClockMs renders H:MM:SS for long content', () => {
  expect(formatPlaybackClockMs(3_912_000)).toBe('1:05:12')
})

test('formatPlaybackClockMs omits hours under one hour', () => {
  expect(formatPlaybackClockMs(125_000)).toBe('2:05')
})

test('formatRemainingClockMs prefixes a minus sign', () => {
  expect(formatRemainingClockMs(3_888_000)).toBe('-1:04:48')
})

test('formatPlaybackRange joins elapsed and remaining', () => {
  expect(formatPlaybackRange(6_312_000, 10_200_000)).toBe(
    '1:45:12 / -1:04:48',
  )
})
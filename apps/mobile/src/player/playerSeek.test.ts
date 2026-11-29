import { expect, test } from 'vitest'
import { SEEK_STEP_MS, seekByDeltaMs } from './playerSeek'

test('SEEK_STEP_MS is ten seconds', () => {
  expect(SEEK_STEP_MS).toBe(10_000)
})

test('seekByDeltaMs clamps at zero', () => {
  expect(seekByDeltaMs(4_000, -SEEK_STEP_MS, 120_000)).toBe(0)
})

test('seekByDeltaMs clamps at duration', () => {
  expect(seekByDeltaMs(115_000, SEEK_STEP_MS, 120_000)).toBe(120_000)
})

test('seekByDeltaMs adds ten seconds in the middle', () => {
  expect(seekByDeltaMs(30_000, SEEK_STEP_MS, 120_000)).toBe(40_000)
})
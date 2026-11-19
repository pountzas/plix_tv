import { expect, test } from 'vitest'
import { resolveResumePositionMs } from './resumePlayback'

test('resolveResumePositionMs prefers explicit startPositionMs', async () => {
  const position = await resolveResumePositionMs('movie-1', 5_000, async () => 9_000)
  expect(position).toBe(5_000)
})

test('resolveResumePositionMs loads saved progress when start is omitted', async () => {
  const position = await resolveResumePositionMs('movie-1', undefined, async () => 42_000)
  expect(position).toBe(42_000)
})

test('resolveResumePositionMs returns zero when nothing is saved', async () => {
  const position = await resolveResumePositionMs('movie-1', undefined, async () => null)
  expect(position).toBe(0)
})

test('resolveResumePositionMs returns zero when getProgress fails', async () => {
  const position = await resolveResumePositionMs('movie-1', undefined, async () => {
    throw new Error('offline')
  })
  expect(position).toBe(0)
})
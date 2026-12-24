import { expect, test } from 'vitest'
import type { MediaVersionDto } from '../api/types'
import { resolveTitlePlaybackMediaId } from './resolveTitlePlayback'

const one: MediaVersionDto = {
  id: 'file-a',
  label: '1080p',
  height: 1080,
  edition: null,
  fileName: 'a.mkv',
}

test('resolveTitlePlaybackMediaId uses the only file id', () => {
  expect(resolveTitlePlaybackMediaId('movie-1', [one])).toBe('file-a')
})

test('resolveTitlePlaybackMediaId falls back to catalog id when versions are empty', () => {
  expect(resolveTitlePlaybackMediaId('movie-1', [])).toBe('movie-1')
})

test('resolveTitlePlaybackMediaId requires an explicit choice for multiple files', () => {
  const two = [one, { ...one, id: 'file-b', fileName: 'b.mkv' }]
  expect(resolveTitlePlaybackMediaId('movie-1', two, 'file-b')).toBe('file-b')
  expect(() => resolveTitlePlaybackMediaId('movie-1', two)).toThrow(/choose/i)
})
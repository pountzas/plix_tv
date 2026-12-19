import { describe, expect, test } from 'vitest'
import {
  formatMovieHeaderMeta,
  movieResumeButtonLabel,
  movieStartPositionMs,
  shouldShowMovieResume,
} from './movieDetailCopy'

describe('movieDetailCopy', () => {
  test('formatMovieHeaderMeta joins year and duration', () => {
    expect(formatMovieHeaderMeta(2024, 7_470_000)).toBe('2024 · 2h 5m')
    expect(formatMovieHeaderMeta(null, null)).toBe('')
  })

  test('shouldShowMovieResume hides watched or zero progress', () => {
    expect(shouldShowMovieResume(120_000, false)).toBe(true)
    expect(shouldShowMovieResume(0, false)).toBe(false)
    expect(shouldShowMovieResume(120_000, true)).toBe(false)
  })

  test('movieResumeButtonLabel uses playback clock', () => {
    expect(movieResumeButtonLabel(125_000)).toBe('Resume from 2:05')
  })

  test('movieStartPositionMs clears on fromStart', () => {
    expect(movieStartPositionMs(90_000, true, false)).toBe(0)
    expect(movieStartPositionMs(90_000, false, false)).toBe(90_000)
  })
})
import { describe, expect, it } from 'vitest'
import type { MovieDetailDto } from '../api/types'
import {
  formatMediaDurationMs,
  formatMovieMeta,
  formatFileAudioLines,
  formatFileSubtitleLines,
  formatFileVideoLine,
  movieMediaChips,
  movieFilePath,
  resumeMovieButtonLabel,
} from './movieDetail'

const heatDetail: MovieDetailDto = {
  id: 'movie-heat',
  title: 'Heat',
  year: 1995,
  libraryId: 'lib-movies',
  posterUrl: null,
  fileName: 'Heat (1995).mkv',
  path: String.raw`C:\Media\Movies\Heat (1995).mkv`,
  durationMs: 10_200_000,
  video: {
    codec: 'h264',
    width: 1920,
    height: 1080,
  },
  audioTracks: [
    {
      index: 1,
      codec: 'ac3',
      language: 'eng',
      channels: 6,
    },
  ],
  subtitleTracks: [
    {
      index: 2,
      codec: 'subrip',
      language: 'ell',
    },
  ],
  progressMs: 6_312_000,
  watched: false,
}

describe('movie detail formatters', () => {
  it('formatMediaDurationMs renders hours and minutes', () => {
    expect(formatMediaDurationMs(10_200_000)).toBe('2h 50m')
  })

  it('formatMovieMeta joins year, duration, and library name', () => {
    expect(formatMovieMeta(1995, 10_200_000, 'Films')).toBe(
      '1995 · 2h 50m · Films',
    )
  })

  it('resumeMovieButtonLabel uses playback clock', () => {
    expect(resumeMovieButtonLabel(6_312_000)).toBe('Resume from 1:45:12')
  })

  it('movieMediaChips lists resolution, video codec, and primary audio', () => {
    expect(movieMediaChips(heatDetail)).toEqual(['1080p', 'H.264', 'AC3 5.1'])
  })

  it('movieFilePath prefers absolute path for trusted-local desktop', () => {
    expect(movieFilePath(heatDetail)).toBe(String.raw`C:\Media\Movies\Heat (1995).mkv`)
  })

  it('formatFileVideoLine describes codec and dimensions', () => {
    expect(formatFileVideoLine(heatDetail.video)).toBe('H.264 · 1920×1080')
  })

  it('formatFileAudioLines describe language and surround audio', () => {
    expect(formatFileAudioLines(heatDetail.audioTracks)).toEqual([
      'English · AC3 5.1',
    ])
  })

  it('formatFileSubtitleLines map track languages', () => {
    expect(formatFileSubtitleLines(heatDetail.subtitleTracks)).toEqual(['Greek'])
  })
})
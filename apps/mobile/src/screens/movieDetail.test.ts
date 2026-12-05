import { expect, test } from 'vitest'
import type { AudioTrackDto, MovieDetailDto, VideoSummaryDto } from '../api/types'
import {
  formatAudioChannelCount,
  formatAudioChipLabel,
  formatAudioFileLine,
  formatDurationShort,
  formatMovieDetailChips,
  formatMovieHeaderMeta,
  formatStreamLanguage,
  formatSubtitleLanguages,
  formatVideoCodecLabel,
  formatVideoFileLine,
  movieResumeButtonLabel,
  resolveLibraryName,
  shouldShowMovieResume,
} from './movieDetail'
import { formatPlaybackClockMs } from '../player/playbackTime'

test('formatDurationShort formats hours and minutes', () => {
  expect(formatDurationShort(10_200_000)).toBe('2h 50m')
  expect(formatDurationShort(3_600_000)).toBe('1h')
  expect(formatDurationShort(90_000)).toBe('2m')
  expect(formatDurationShort(null)).toBeNull()
})

test('formatPlaybackClockMs formats resume timecode', () => {
  expect(formatPlaybackClockMs(6_312_000)).toBe('1:45:12')
})

test('formatAudioChannelCount uses channel count for file section', () => {
  expect(formatAudioChannelCount(6)).toBe('6 ch')
  expect(formatAudioChannelCount(2)).toBe('2 ch')
  expect(formatAudioChannelCount(null)).toBeNull()
})

test('formatAudioChipLabel maps six channels to 5.1 surround', () => {
  expect(formatAudioChipLabel({ codec: 'ac3', channels: 6 })).toBe('AC3 5.1')
  expect(formatAudioChipLabel({ codec: null, channels: 2 })).toBe('2.0')
})

test('formatVideoCodecLabel normalizes h264', () => {
  expect(formatVideoCodecLabel('h264')).toBe('H.264')
  expect(formatVideoCodecLabel('hevc')).toBe('H.265')
})

test('formatMovieHeaderMeta joins year and runtime', () => {
  expect(formatMovieHeaderMeta(1995, 10_200_000)).toBe('1995 · 2h 50m')
  expect(formatMovieHeaderMeta(null, 10_200_000)).toBe('2h 50m')
})

test('formatMovieDetailChips omits direct play and empty values', () => {
  const video: VideoSummaryDto = { codec: 'h264', width: 1920, height: 1080 }
  const audio: AudioTrackDto = { index: 1, codec: 'ac3', language: 'eng', channels: 6 }
  expect(formatMovieDetailChips(video, audio)).toEqual(['1080p', 'H.264', 'AC3 5.1'])
})

test('formatStreamLanguage maps common probe codes', () => {
  expect(formatStreamLanguage('eng')).toBe('English')
  expect(formatStreamLanguage('ell')).toBe('Greek')
})

test('formatSubtitleLanguages joins unique labels', () => {
  expect(
    formatSubtitleLanguages([
      { index: 1, language: 'eng', codec: 'subrip' },
      { index: 2, language: 'ell', codec: 'subrip' },
    ]),
  ).toBe('English, Greek')
})

test('formatVideoFileLine joins codec and resolution', () => {
  expect(
    formatVideoFileLine({ codec: 'h264', width: 1920, height: 1080 }),
  ).toBe('H.264 · 1920×1080')
})

test('formatAudioFileLine joins language codec and channels', () => {
  expect(
    formatAudioFileLine({ index: 1, codec: 'ac3', language: 'eng', channels: 6 }),
  ).toBe('English · AC3 · 6 ch')
})

test('shouldShowMovieResume is true only when progress is positive', () => {
  expect(shouldShowMovieResume(6_312_000)).toBe(true)
  expect(shouldShowMovieResume(0)).toBe(false)
  expect(shouldShowMovieResume(null)).toBe(false)
})

test('movieResumeButtonLabel includes formatted position', () => {
  expect(movieResumeButtonLabel(6_312_000)).toBe('Resume from 1:45:12')
})

test('resolveLibraryName finds library by id', () => {
  expect(
    resolveLibraryName('lib-movies', [
      { id: 'lib-movies', name: 'Movies', kind: 'movies', path: 'C:/M' },
    ]),
  ).toBe('Movies')
  expect(resolveLibraryName('missing', [])).toBeNull()
})

const sampleMovie: MovieDetailDto = {
  id: 'm-heat',
  title: 'Heat',
  year: 1995,
  libraryId: 'lib-movies',
  fileName: 'Heat (1995).mkv',
  durationMs: 10_200_000,
  progressMs: 6_312_000,
  watched: false,
  video: { codec: 'h264', width: 1920, height: 1080 },
  audioTracks: [{ index: 1, codec: 'ac3', language: 'eng', channels: 6 }],
  subtitleTracks: [{ index: 2, language: 'ell', codec: 'subrip' }],
}

test('sample movie detail fixtures align with API shape', () => {
  expect(sampleMovie.fileName).toBe('Heat (1995).mkv')
})
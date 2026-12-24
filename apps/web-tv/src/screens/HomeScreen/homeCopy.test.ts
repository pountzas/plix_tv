import type { ContinueWatchingItemDto } from '@plix/api'
import { describe, expect, test } from 'vitest'
import {
  continueWatchingCardSubtitle,
  continueWatchingCardTitle,
  formatPlaybackClock,
  progressFraction,
  showsSeasonLabel,
} from './homeCopy'

describe('homeCopy', () => {
  test('continueWatchingCardTitle formats episode with show', () => {
    const item: ContinueWatchingItemDto = {
      mediaId: 'ep-1',
      mediaKind: 'episode',
      title: 'Honeydew',
      showTitle: 'The Bear',
      seasonNumber: 2,
      episodeNumber: 4,
      progressMode: 'position',
      positionMs: 680_000,
      durationMs: 1_360_000,
      posterUrl: null,
    }
    expect(continueWatchingCardTitle(item)).toBe('The Bear · S2 E4')
  })

  test('continueWatchingCardSubtitle episode shows title and time left', () => {
    const item: ContinueWatchingItemDto = {
      mediaId: 'ep-1',
      mediaKind: 'episode',
      title: 'Honeydew',
      showTitle: 'The Bear',
      seasonNumber: 2,
      episodeNumber: 4,
      progressMode: 'position',
      positionMs: 680_000,
      durationMs: 1_360_000,
      posterUrl: null,
    }
    expect(continueWatchingCardSubtitle(item, {})).toBe(
      "'Honeydew' · 11:20 left",
    )
  })

  test('continueWatchingCardSubtitle movie shows year and resume clock', () => {
    const item: ContinueWatchingItemDto = {
      mediaId: 'm-heat',
      mediaKind: 'movie',
      title: 'Heat',
      progressMode: 'position',
      positionMs: 6_312_000,
      durationMs: null,
      posterUrl: null,
    }
    expect(continueWatchingCardSubtitle(item, { 'm-heat': 1995 })).toBe(
      '1995 · resume 1:45:12',
    )
  })

  test('progressFraction clamps and returns null without duration', () => {
    expect(progressFraction(100, null)).toBeNull()
    expect(progressFraction(900_000, 3_600_000)).toBeCloseTo(0.25, 3)
    expect(progressFraction(5_000, 1_000)).toBe(1)
    expect(progressFraction(-1, 100)).toBe(0)
  })

  test('formatPlaybackClock formats hours minutes seconds', () => {
    expect(formatPlaybackClock(680_000)).toBe('11:20')
    expect(formatPlaybackClock(6_312_000)).toBe('1:45:12')
  })

  test('showsSeasonLabel pluralizes season count', () => {
    expect(showsSeasonLabel(0)).toBe('')
    expect(showsSeasonLabel(1)).toBe('1 season')
    expect(showsSeasonLabel(3)).toBe('3 seasons')
  })
})
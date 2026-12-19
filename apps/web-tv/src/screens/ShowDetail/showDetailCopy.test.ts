import type { EpisodeDto, SeasonSummaryDto } from '@plix/api'
import { describe, expect, test } from 'vitest'
import {
  episodeProgressTag,
  episodeStartPositionMs,
  findEpisodeById,
  firstEpisode,
  formatShowMeta,
  resumeButtonLabel,
  seasonNumbersFromShow,
  seasonTabLabel,
} from './showDetailCopy'

const sampleEpisodes: EpisodeDto[] = [
  {
    id: 'ep-s1e1',
    seasonNumber: 1,
    episodeNumber: 1,
    title: 'Pilot',
    missing: false,
    progressMs: 0,
    watched: false,
    durationMs: 3_600_000,
  },
  {
    id: 'ep-s1e2',
    seasonNumber: 1,
    episodeNumber: 2,
    title: null,
    missing: false,
    progressMs: 0,
    watched: true,
    durationMs: 3_600_000,
  },
  {
    id: 'ep-s2e4',
    seasonNumber: 2,
    episodeNumber: 4,
    title: 'Forks',
    missing: false,
    progressMs: 90_000,
    watched: false,
    durationMs: 3_600_000,
  },
]

describe('showDetailCopy', () => {
  test('formatShowMeta combines season and episode counts', () => {
    expect(formatShowMeta(3, 28)).toBe('3 seasons · 28 episodes')
    expect(formatShowMeta(3, 24, 28)).toBe('3 seasons · 24/28 episodes')
    expect(formatShowMeta(1, 1)).toBe('1 season · 1 episode')
  })

  test('seasonTabLabel mentions missing episodes in season', () => {
    const season: SeasonSummaryDto = {
      seasonNumber: 2,
      episodeCount: 7,
      expectedEpisodeCount: 8,
    }
    expect(seasonTabLabel(2, season)).toBe('Season 2\n1 missing')
    expect(seasonTabLabel(1, { ...season, seasonNumber: 1, episodeCount: 8 })).toBe(
      'Season 1',
    )
  })

  test('episodeProgressTag shows watched or clock time left', () => {
    expect(episodeProgressTag(sampleEpisodes[1])).toBe('Watched')
    expect(episodeProgressTag(sampleEpisodes[0])).toBeNull()
    expect(episodeProgressTag(sampleEpisodes[2])).toBe('58:30 left')
    expect(
      episodeProgressTag({ ...sampleEpisodes[2], durationMs: null }),
    ).toBeNull()
  })

  test('resumeButtonLabel includes season episode and title', () => {
    expect(resumeButtonLabel(sampleEpisodes[2])).toBe("Resume S2 · E4 'Forks'")
    expect(resumeButtonLabel(sampleEpisodes[1])).toBe('Resume S1 · E2')
  })

  test('findEpisodeById and firstEpisode skip missing rows', () => {
    expect(findEpisodeById(sampleEpisodes, 'ep-s2e4')?.episodeNumber).toBe(4)
    expect(findEpisodeById(sampleEpisodes, 'missing')).toBeNull()
    expect(firstEpisode(sampleEpisodes)?.id).toBe('ep-s1e1')
    const withMissing: EpisodeDto[] = [
      ...sampleEpisodes,
      {
        id: 'ep-s1e3',
        seasonNumber: 1,
        episodeNumber: 3,
        title: 'Gap',
        missing: true,
        progressMs: 0,
        watched: false,
        durationMs: null,
      },
    ]
    expect(findEpisodeById(withMissing, 'ep-s1e3')).toBeNull()
    expect(firstEpisode(withMissing)?.id).toBe('ep-s1e1')
  })

  test('seasonNumbersFromShow prefers show seasons', () => {
    expect(
      seasonNumbersFromShow(
        [
          { seasonNumber: 1, episodeCount: 8, expectedEpisodeCount: 8 },
          { seasonNumber: 2, episodeCount: 8, expectedEpisodeCount: 8 },
          { seasonNumber: 3, episodeCount: 12, expectedEpisodeCount: 12 },
        ],
        [],
      ),
    ).toEqual([1, 2, 3])
    expect(seasonNumbersFromShow([], sampleEpisodes)).toEqual([1, 2])
  })

  test('episodeStartPositionMs respects fromStart and watched', () => {
    expect(episodeStartPositionMs(sampleEpisodes[2], true)).toBe(0)
    expect(episodeStartPositionMs(sampleEpisodes[2], false)).toBe(90_000)
    expect(episodeStartPositionMs(sampleEpisodes[1], false)).toBe(0)
  })
})
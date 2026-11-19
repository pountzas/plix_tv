import { describe, expect, it } from 'vitest'
import type { EpisodeDto } from '../api/types'
import {
  episodeProgressTag,
  episodeRowTitle,
  episodesForSeason,
  findEpisodeById,
  formatShowMeta,
  resumeButtonLabel,
} from './showDetail'

const sampleEpisodes: EpisodeDto[] = [
  {
    id: 'ep-s1e1',
    seasonNumber: 1,
    episodeNumber: 1,
    title: 'Pilot',
    progressMs: 0,
    watched: false,
    durationMs: null,
  },
  {
    id: 'ep-s1e2',
    seasonNumber: 1,
    episodeNumber: 2,
    title: null,
    progressMs: 0,
    watched: true,
    durationMs: null,
  },
  {
    id: 'ep-s2e4',
    seasonNumber: 2,
    episodeNumber: 4,
    title: 'Forks',
    progressMs: 90_000,
    watched: false,
    durationMs: 3_600_000,
  },
]

describe('showDetail helpers', () => {
  it('formatShowMeta combines season and episode counts', () => {
    expect(formatShowMeta(3, 28)).toBe('3 seasons · 28 episodes')
    expect(formatShowMeta(1, 1)).toBe('1 season · 1 episode')
  })

  it('episodeRowTitle formats code and optional title', () => {
    expect(episodeRowTitle(sampleEpisodes[0])).toBe('S1 E1 Pilot')
    expect(episodeRowTitle(sampleEpisodes[1])).toBe('S1 E2')
  })

  it('episodeProgressTag shows Watched, time left, or In progress', () => {
    expect(episodeProgressTag(sampleEpisodes[1])).toBe('Watched')
    expect(episodeProgressTag(sampleEpisodes[0])).toBeNull()
    expect(episodeProgressTag(sampleEpisodes[2])).toBe('58m left')
    expect(
      episodeProgressTag({
        ...sampleEpisodes[2],
        durationMs: null,
      }),
    ).toBeNull()
  })

  it('episodesForSeason filters episodes', () => {
    expect(episodesForSeason(sampleEpisodes, 1).map((ep) => ep.id)).toEqual([
      'ep-s1e1',
      'ep-s1e2',
    ])
  })

  it('findEpisodeById finds a resume target', () => {
    expect(findEpisodeById(sampleEpisodes, 'ep-s2e4')?.episodeNumber).toBe(4)
    expect(findEpisodeById(sampleEpisodes, 'missing')).toBeNull()
  })

  it('resumeButtonLabel includes season and episode numbers', () => {
    expect(resumeButtonLabel(sampleEpisodes[2])).toBe('Resume S2 E4')
  })
})
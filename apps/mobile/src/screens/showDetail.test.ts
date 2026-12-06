import { describe, expect, it } from 'vitest'
import type { EpisodeDto } from '../api/types'
import {
  episodeListHeading,
  episodeProgressTag,
  episodeRowTag,
  episodeRowTitle,
  episodesForSeason,
  findEpisodeById,
  formatShowMeta,
  isEpisodePlayable,
  resumeButtonLabel,
} from './showDetail'

const sampleEpisodes: EpisodeDto[] = [
  {
    id: 'ep-s1e1',
    seasonNumber: 1,
    episodeNumber: 1,
    title: 'Pilot',
    missing: false,
    progressMs: 0,
    watched: false,
    durationMs: null,
  },
  {
    id: 'ep-s1e2',
    seasonNumber: 1,
    episodeNumber: 2,
    title: null,
    missing: false,
    progressMs: 0,
    watched: true,
    durationMs: null,
  },
  {
    id: 'ep-s2e4',
    seasonNumber: 2,
    episodeNumber: 4,
    title: 'Honeydew',
    missing: false,
    progressMs: 90_000,
    watched: false,
    durationMs: 3_600_000,
  },
  {
    id: 'ep-s2e5',
    seasonNumber: 2,
    episodeNumber: 5,
    title: 'To be found',
    missing: true,
    progressMs: 0,
    watched: false,
    durationMs: null,
  },
]

describe('showDetail helpers', () => {
  it('formatShowMeta combines season and episode counts', () => {
    expect(formatShowMeta(3, 28)).toBe('3 seasons · 28 episodes')
    expect(formatShowMeta(1, 1)).toBe('1 season · 1 episode')
    expect(formatShowMeta(undefined, undefined)).toBe('')
    expect(formatShowMeta(3, 24, 28)).toBe('3 seasons · 24/28 episodes')
    expect(formatShowMeta(1, 1, 1)).toBe('1 season · 1 episode')
  })

  it('episodeRowTitle formats code and optional title', () => {
    expect(episodeRowTitle(sampleEpisodes[0])).toBe('S1 E1 Pilot')
    expect(episodeRowTitle(sampleEpisodes[1])).toBe('S1 E2')
  })

  it('episodeListHeading formats numbered title line', () => {
    expect(episodeListHeading(sampleEpisodes[2])).toBe('4. Honeydew')
    expect(episodeListHeading(sampleEpisodes[1])).toBe('2.')
  })

  it('episodeProgressTag shows Watched or Resume', () => {
    expect(episodeProgressTag(sampleEpisodes[1])).toBe('Watched')
    expect(episodeProgressTag(sampleEpisodes[0])).toBeNull()
    expect(episodeProgressTag(sampleEpisodes[2])).toBe('Resume')
    expect(episodeProgressTag(sampleEpisodes[3])).toBeNull()
  })

  it('episodeRowTag shows Missing for placeholder episodes', () => {
    expect(episodeRowTag(sampleEpisodes[3])).toBe('Missing')
    expect(episodeRowTag(sampleEpisodes[2])).toBe('Resume')
  })

  it('isEpisodePlayable is false for missing episodes', () => {
    expect(isEpisodePlayable(sampleEpisodes[0])).toBe(true)
    expect(isEpisodePlayable(sampleEpisodes[3])).toBe(false)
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

  it('resumeButtonLabel includes season, episode, and title', () => {
    expect(resumeButtonLabel(sampleEpisodes[2])).toBe(
      "Resume S2 · E4 'Honeydew'",
    )
    expect(resumeButtonLabel(sampleEpisodes[1])).toBe('Resume S1 · E2')
  })
})
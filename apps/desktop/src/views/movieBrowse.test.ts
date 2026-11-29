import { describe, expect, it } from 'vitest'
import type { ContinueWatchingItemDto, MovieDto } from '../api/types'
import {
  browseMovies,
  continueWatchingLabel,
  formatResumeClock,
} from './movieBrowse'

const sampleMovies: MovieDto[] = [
  {
    id: 'movie-heat',
    title: 'Heat',
    year: 1995,
    libraryId: 'lib-1',
    posterUrl: '/images/heat',
  },
  {
    id: 'movie-ronin',
    title: 'Ronin',
    year: 1998,
    libraryId: 'lib-1',
    posterUrl: null,
  },
  {
    id: 'movie-arc',
    title: 'Arcane',
    year: null,
    libraryId: 'lib-1',
    posterUrl: null,
  },
]

describe('movieBrowse helpers', () => {
  it('formatResumeClock renders h:mm:ss when an hour or more', () => {
    expect(formatResumeClock(6_312_000)).toBe('1:45:12')
    expect(formatResumeClock(90_000)).toBe('1:30')
  })

  it('browseMovies filters by title and sorts A–Z', () => {
    expect(browseMovies(sampleMovies, '', 'title-asc').map((m) => m.title)).toEqual([
      'Arcane',
      'Heat',
      'Ronin',
    ])
    expect(browseMovies(sampleMovies, 'ron', 'title-asc').map((m) => m.title)).toEqual([
      'Ronin',
    ])
  })

  it('browseMovies sorts by year descending', () => {
    expect(
      browseMovies(sampleMovies, '', 'year-desc').map((m) => m.title),
    ).toEqual(['Ronin', 'Heat', 'Arcane'])
  })

  it('browseMovies sorts by title Z–A and year ascending', () => {
    expect(
      browseMovies(sampleMovies, '', 'title-desc').map((m) => m.title),
    ).toEqual(['Ronin', 'Heat', 'Arcane'])
    expect(
      browseMovies(sampleMovies, '', 'year-asc').map((m) => m.title),
    ).toEqual(['Heat', 'Ronin', 'Arcane'])
  })

  it('continueWatchingLabel formats movie and episode rows', () => {
    const years = new Map<string, number | null>([
      ['movie-heat', 1995],
    ])
    const movie: ContinueWatchingItemDto = {
      mediaId: 'movie-heat',
      mediaKind: 'movie',
      title: 'Heat',
      positionMs: 6_312_000,
      durationMs: 10_800_000,
      posterUrl: '/images/heat',
    }
    const episode: ContinueWatchingItemDto = {
      mediaId: 'ep-s2e4',
      mediaKind: 'episode',
      title: 'Honeydew',
      showTitle: 'The Bear',
      seasonNumber: 2,
      episodeNumber: 4,
      positionMs: 90_000,
      durationMs: 3_600_000,
      posterUrl: null,
    }

    expect(continueWatchingLabel(movie, years)).toBe(
      'Heat · 1995 · resume 1:45:12',
    )
    expect(continueWatchingLabel(episode, years)).toBe('The Bear · S2 E4')
  })
})
import { expect, test } from 'vitest'
import type { ContinueWatchingItemDto, MovieDto, ShowDto } from '../api/types'
import type { EpisodePlayRow, SeasonSection } from './libraryRows'
import {
  continueWatchingCardTitle,
  episodePlayRows,
  libraryScreenInitialOpenShowId,
  libraryScreenInitialTab,
  moviesGridHeading,
  moviePosterSource,
  musicSection,
  posterInitials,
  progressFraction,
  seasonSections,
  showsGridHeading,
  showsSection,
  sortMoviesAz,
  sortShowsAz,
  showSeasonCountLabel,
} from './libraryRows'

const pairing = { baseUrl: 'http://192.168.1.5:32400', token: 'secret' }

test('moviePosterSource uses uri when posterUrl is a string', () => {
  expect(moviePosterSource({ posterUrl: '/images/m1' }, pairing)).toEqual({
    uri: 'http://192.168.1.5:32400/images/m1',
    headers: { Authorization: 'Bearer secret' },
  })
})

test('moviePosterSource is null when posterUrl is null or absent', () => {
  expect(moviePosterSource({ posterUrl: null }, pairing)).toBeNull()
  expect(moviePosterSource({}, pairing)).toBeNull()
})

test('showsSection lists show titles under Shows', () => {
  expect(
    showsSection([
      {
        id: 'show-bear',
        title: 'The Bear',
        libraryId: 'lib-tv',
        posterUrl: null,
      },
    ]),
  ).toEqual({
    heading: 'Shows',
    shows: [
      {
        id: 'show-bear',
        title: 'The Bear',
        libraryId: 'lib-tv',
        posterUrl: null,
      },
    ],
  })
})

test('showsSection is null when there are no shows', () => {
  expect(showsSection([])).toBeNull()
})

test('episodePlayRows starts The Bear S2 E4 as an episode', () => {
  const rows: EpisodePlayRow[] = episodePlayRows([
      {
        id: 'ep-bear-s2e4',
        seasonNumber: 2,
        episodeNumber: 4,
        title: null,
      },
    ])
  expect(rows).toEqual([
    {
      seasonNumber: 2,
      mediaId: 'ep-bear-s2e4',
      mediaKind: 'episode',
      label: 'S2 E4',
    },
  ])
})

test('episodePlayRows includes the episode title in the label', () => {
  expect(
    episodePlayRows([
      {
        id: 'ep-honeydew',
        seasonNumber: 2,
        episodeNumber: 4,
        title: 'Honeydew',
      },
    ]),
  ).toEqual([
    {
      seasonNumber: 2,
      mediaId: 'ep-honeydew',
      mediaKind: 'episode',
      label: 'S2 E4 Honeydew',
    },
  ])
})

test('seasonSections groups episodes under season headings', () => {
  const sections: SeasonSection[] = seasonSections([
      {
        id: 'ep-pilot',
        seasonNumber: 1,
        episodeNumber: 1,
        title: 'Pilot',
      },
      {
        id: 'ep-bear-s2e4',
        seasonNumber: 2,
        episodeNumber: 4,
        title: null,
      },
    ])
  expect(sections).toEqual([
    {
      seasonNumber: 1,
      heading: 'Season 1',
      episodes: [
        {
          seasonNumber: 1,
          mediaId: 'ep-pilot',
          mediaKind: 'episode',
          label: 'S1 E1 Pilot',
        },
      ],
    },
    {
      seasonNumber: 2,
      heading: 'Season 2',
      episodes: [
        {
          seasonNumber: 2,
          mediaId: 'ep-bear-s2e4',
          mediaKind: 'episode',
          label: 'S2 E4',
        },
      ],
    },
  ])
})

test('musicSection lists track titles under Music', () => {
  expect(
    musicSection([
      {
        id: 't1',
        libraryId: 'lib-music',
        artistId: 'a1',
        albumId: 'al1',
        title: 'Teardrop',
        trackNumber: 1,
        path: '/music/teardrop.flac',
      },
    ]),
  ).toEqual({ heading: 'Music', titles: ['Teardrop'], playIds: ['t1'] })
})

test('sortMoviesAz orders titles A–Z', () => {
  const movies: MovieDto[] = [
    { id: 'm-heat', title: 'Heat', year: 1995, libraryId: 'lib' },
    { id: 'm-avatar', title: 'Avatar', year: 2009, libraryId: 'lib' },
    { id: 'm-bear', title: 'The Bear', year: null, libraryId: 'lib' },
  ]
  expect(sortMoviesAz(movies).map((row) => row.title)).toEqual([
    'Avatar',
    'Heat',
    'The Bear',
  ])
})

test('sortShowsAz orders titles A–Z', () => {
  const shows: ShowDto[] = [
    { id: 's-bear', title: 'The Bear', libraryId: 'lib' },
    { id: 's-ad', title: 'Adolescence', libraryId: 'lib' },
  ]
  expect(sortShowsAz(shows).map((row) => row.title)).toEqual([
    'Adolescence',
    'The Bear',
  ])
})

test('moviesGridHeading shows count and A–Z', () => {
  expect(moviesGridHeading(128)).toBe('All movies · 128 · A–Z')
})

test('showsGridHeading shows count and A–Z', () => {
  expect(showsGridHeading(24)).toBe('All shows · 24 · A–Z')
})

test('showSeasonCountLabel pluralizes season count', () => {
  expect(showSeasonCountLabel(1)).toBe('1 season')
  expect(showSeasonCountLabel(3)).toBe('3 seasons')
})

test('progressFraction clamps position over duration', () => {
  expect(progressFraction(900_000, 3_600_000)).toBeCloseTo(0.25)
  expect(progressFraction(4_000, 0)).toBeNull()
  expect(progressFraction(100, null)).toBeNull()
})

test('posterInitials uses up to two word initials', () => {
  expect(posterInitials('The Bear')).toBe('TB')
  expect(posterInitials('Heat')).toBe('HE')
})

test('continueWatchingCardTitle formats episode with show and code', () => {
  const item: ContinueWatchingItemDto = {
    mediaId: 'ep-bear-s2e4',
    mediaKind: 'episode',
    title: 'Honeydew',
    showTitle: 'The Bear',
    seasonNumber: 2,
    episodeNumber: 4,
    positionMs: 120_000,
    durationMs: 600_000,
    posterUrl: null,
  }
  expect(continueWatchingCardTitle(item)).toBe('The Bear · S2 E4')
})

test('continueWatchingCardTitle uses movie title', () => {
  const item: ContinueWatchingItemDto = {
    mediaId: 'm-heat',
    mediaKind: 'movie',
    title: 'Heat',
    positionMs: 1,
    durationMs: 100,
    posterUrl: null,
  }
  expect(continueWatchingCardTitle(item)).toBe('Heat')
})

test('progressFraction caps at 1 and floors at 0', () => {
  expect(progressFraction(5000, 1000)).toBe(1)
  expect(progressFraction(-1, 100)).toBe(0)
})

test('showSeasonCountLabel is empty when season count is unknown', () => {
  expect(showSeasonCountLabel(undefined)).toBe('')
})

test('posterInitials is empty for whitespace-only titles', () => {
  expect(posterInitials('  ')).toBe('')
})

test('continueWatchingCardTitle uses episode title when season numbers are missing', () => {
  const item: ContinueWatchingItemDto = {
    mediaId: 'ep-bear',
    mediaKind: 'episode',
    title: 'Honeydew',
    showTitle: 'The Bear',
    positionMs: 1,
    durationMs: 100,
    posterUrl: null,
  }
  expect(continueWatchingCardTitle(item)).toBe('The Bear · Honeydew')
})

test('libraryScreenInitialTab selects shows when opening from search', () => {
  expect(libraryScreenInitialTab('show-bear')).toBe('shows')
  expect(libraryScreenInitialTab(undefined)).toBe('movies')
})

test('libraryScreenInitialOpenShowId opens the requested show', () => {
  expect(libraryScreenInitialOpenShowId('show-bear')).toBe('show-bear')
  expect(libraryScreenInitialOpenShowId(undefined)).toBeNull()
})

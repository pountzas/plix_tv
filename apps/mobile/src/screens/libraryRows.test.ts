import { expect, test } from 'vitest'
import {
  episodePlayRows,
  moviePosterSource,
  musicSection,
  seasonSections,
  showsSection,
} from './libraryRows'

const pairing = { baseUrl: 'http://192.168.1.5:32400', token: 'secret' }

test('moviePosterSource uses uri when posterUrl is a string', () => {
  expect(
    moviePosterSource(
      {
        id: 'm1',
        title: 'Heat',
        year: 1995,
        libraryId: 'lib1',
        posterUrl: '/images/m1',
      },
      pairing,
    ),
  ).toEqual({
    uri: 'http://192.168.1.5:32400/images/m1',
    headers: { Authorization: 'Bearer secret' },
  })
})

test('moviePosterSource is null when posterUrl is null or absent', () => {
  expect(
    moviePosterSource(
      {
        id: 'm1',
        title: 'Heat',
        year: 1995,
        libraryId: 'lib1',
        posterUrl: null,
      },
      pairing,
    ),
  ).toBeNull()
  expect(
    moviePosterSource(
      {
        id: 'm2',
        title: 'Heat',
        year: 1995,
        libraryId: 'lib1',
      },
      pairing,
    ),
  ).toBeNull()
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
  expect(
    episodePlayRows([
      {
        id: 'ep-bear-s2e4',
        seasonNumber: 2,
        episodeNumber: 4,
        title: null,
      },
    ]),
  ).toEqual([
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
  expect(
    seasonSections([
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
    ]),
  ).toEqual([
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

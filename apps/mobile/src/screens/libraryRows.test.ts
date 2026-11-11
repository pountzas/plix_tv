import { expect, test } from 'vitest'
import { moviePosterSource, musicSection } from './libraryRows'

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

import { expect, test } from 'vitest'
import { moviePosterSource, musicSection } from './libraryRows'

test('moviePosterSource uses uri when posterUrl is a string', () => {
  expect(
    moviePosterSource({
      id: 'm1',
      title: 'Heat',
      year: 1995,
      libraryId: 'lib1',
      posterUrl: 'http://192.168.1.5:32400/images/m1',
    }),
  ).toEqual({ uri: 'http://192.168.1.5:32400/images/m1' })
})

test('moviePosterSource is null when posterUrl is null or absent', () => {
  expect(
    moviePosterSource({
      id: 'm1',
      title: 'Heat',
      year: 1995,
      libraryId: 'lib1',
      posterUrl: null,
    }),
  ).toBeNull()
  expect(
    moviePosterSource({
      id: 'm2',
      title: 'Heat',
      year: 1995,
      libraryId: 'lib1',
    }),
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

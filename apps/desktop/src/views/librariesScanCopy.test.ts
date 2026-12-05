import { describe, expect, it } from 'vitest'
import {
  formatLastScanLine,
  libraryKindLabel,
  scanToastMessage,
} from './librariesScanCopy'

describe('librariesScanCopy', () => {
  it('libraryKindLabel maps API kinds to UI labels', () => {
    expect(libraryKindLabel('movies')).toBe('Movies')
    expect(libraryKindLabel('tv')).toBe('TV shows')
    expect(libraryKindLabel('music')).toBe('Music')
  })

  it('formatLastScanLine includes movies and episodes for video libraries', () => {
    expect(
      formatLastScanLine(
        {
          filesSeen: 132,
          moviesUpserted: 128,
          episodesUpserted: 0,
          tracksUpserted: 0,
        },
        'movies',
      ),
    ).toBe('Last scan: 132 files seen · 128 movies · 0 episodes')
  })

  it('formatLastScanLine includes tracks for music libraries', () => {
    expect(
      formatLastScanLine(
        {
          filesSeen: 40,
          moviesUpserted: 0,
          episodesUpserted: 0,
          tracksUpserted: 38,
        },
        'music',
      ),
    ).toBe('Last scan: 40 files seen · 38 tracks')
  })

  it('scanToastMessage uses the films headline for movie libraries', () => {
    const summary = {
      filesSeen: 10,
      moviesUpserted: 9,
      episodesUpserted: 0,
      tracksUpserted: 0,
    }
    expect(scanToastMessage('Films', 'movies', summary)).toBe(
      'Films scanned · Films · Last scan: 10 files seen · 9 movies · 0 episodes',
    )
  })
})
import { describe, expect, it } from 'vitest'
import {
  formatLastScanLine,
  formatScanProgressLine,
  libraryKindLabel,
  scanToastMessage,
} from './librariesScanCopy'

describe('librariesScanCopy', () => {
  it('libraryKindLabel maps API kinds to UI labels', () => {
    expect(libraryKindLabel('movies')).toBe('Movies')
    expect(libraryKindLabel('tv')).toBe('TV shows')
    expect(libraryKindLabel('music')).toBe('Music')
    expect(libraryKindLabel('memories')).toBe('Memories')
    expect(libraryKindLabel('greekFreeTv')).toBe('Greek free TV')
    expect(libraryKindLabel('greekFreeTv', 'el-GR')).toBe('Δωρεάν ελληνική TV')
    expect(libraryKindLabel('greekFreeTv', 'el')).toBe('Δωρεάν ελληνική TV')
  })

  it('formatLastScanLine uses title count for Greek free TV', () => {
    expect(
      formatLastScanLine(
        {
          filesSeen: 42,
          moviesUpserted: 0,
          episodesUpserted: 0,
          tracksUpserted: 0,
        },
        'greekFreeTv',
      ),
    ).toBe('Last scan: 42 titles')
  })

  it('formatLastScanLine includes items for memories libraries', () => {
    expect(
      formatLastScanLine(
        {
          filesSeen: 24,
          moviesUpserted: 0,
          episodesUpserted: 0,
          tracksUpserted: 0,
        },
        'memories',
      ),
    ).toBe('Last scan: 24 files seen · 24 items')
  })

  it('scanToastMessage uses the memories headline', () => {
    const summary = {
      filesSeen: 5,
      moviesUpserted: 0,
      episodesUpserted: 0,
      tracksUpserted: 0,
    }
    expect(scanToastMessage('Trips', 'memories', summary)).toBe(
      'Memories scanned · Trips · Last scan: 5 files seen · 5 items',
    )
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

  it('formatScanProgressLine shows seen and total file counts', () => {
    expect(formatScanProgressLine(7, 20)).toBe('Scanning: 7 / 20 files')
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
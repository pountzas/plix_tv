import { describe, expect, it } from 'vitest'
import { resolveWatchHandoff } from './resolveWatchHandoff.js'

const TMDB_NETFLIX_WATCH = 'https://www.themoviedb.org/movie/550/watch?locale=GR'

describe('resolveWatchHandoff', () => {
  it('returns a Netflix title link on TV with source=30 and /title/, never /watch/', () => {
    const result = resolveWatchHandoff({
      providerId: 8,
      platform: 'tv',
      serviceTitleId: '60020623',
      isPackageInstalled: true,
    })
    expect(result).toEqual({
      kind: 'titleLink',
      url: 'https://www.netflix.com/title/60020623?source=30',
    })
    if (result.kind === 'titleLink') {
      expect(result.url).toContain('/title/')
      expect(result.url).not.toContain('/watch/')
      expect(result.url).toContain('source=30')
    }
  })

  it('returns a Netflix title link on phone without TV-only query params', () => {
    const result = resolveWatchHandoff({
      providerId: 8,
      platform: 'phone',
      serviceTitleId: '60020623',
      isPackageInstalled: true,
    })
    expect(result).toEqual({
      kind: 'titleLink',
      url: 'https://www.netflix.com/title/60020623',
    })
  })

  it('returns a title link on desktop when a service title id exists', () => {
    const result = resolveWatchHandoff({
      providerId: 337,
      platform: 'desktop',
      serviceTitleId: 'abc123',
      isPackageInstalled: true,
    })
    expect(result).toEqual({
      kind: 'titleLink',
      url: 'https://www.disneyplus.com/browse/entity-abc123',
    })
  })

  it('on TV with a service title id reports not installed when the app package is missing', () => {
    const result = resolveWatchHandoff({
      providerId: 8,
      platform: 'tv',
      serviceTitleId: '60020623',
      isPackageInstalled: false,
    })
    expect(result).toEqual({
      kind: 'notInstalled',
      homepage: 'https://www.netflix.com',
      packageName: 'com.netflix.ninja',
    })
  })

  it('on TV without a service title id launches the installed official app with a search hint', () => {
    const result = resolveWatchHandoff({
      providerId: 8,
      platform: 'tv',
      isPackageInstalled: true,
      titleSearchHint: 'Heat (1995)',
    })
    expect(result).toEqual({
      kind: 'launchApp',
      packageName: 'com.netflix.ninja',
      searchTitleHint: 'Heat (1995)',
    })
  })

  it('on phone without a service title id prefers the TMDB watch URL', () => {
    const result = resolveWatchHandoff({
      providerId: 8,
      platform: 'phone',
      tmdbWatchUrl: TMDB_NETFLIX_WATCH,
      isPackageInstalled: true,
    })
    expect(result).toEqual({
      kind: 'tmdbWatchUrl',
      url: TMDB_NETFLIX_WATCH,
    })
  })

  it('on desktop without a service title id falls back to the official homepage when TMDB URL is missing', () => {
    const result = resolveWatchHandoff({
      providerId: 350,
      platform: 'desktop',
      isPackageInstalled: true,
    })
    expect(result).toEqual({
      kind: 'homepage',
      url: 'https://tv.apple.com/',
    })
  })

  it('reports not installed when the official app package is missing', () => {
    const result = resolveWatchHandoff({
      providerId: 337,
      platform: 'tv',
      isPackageInstalled: false,
    })
    expect(result).toEqual({
      kind: 'notInstalled',
      homepage: 'https://www.disneyplus.com',
      packageName: 'com.disney.disneyplus',
    })
  })

  it('returns unavailable for an unknown TMDB provider id', () => {
    const result = resolveWatchHandoff({
      providerId: 999_999,
      platform: 'phone',
      tmdbWatchUrl: TMDB_NETFLIX_WATCH,
    })
    expect(result).toEqual({ kind: 'unavailable' })
  })

  it('never invents a title link when no service title id was supplied', () => {
    const result = resolveWatchHandoff({
      providerId: 8,
      platform: 'tv',
      isPackageInstalled: true,
      titleSearchHint: 'Inception',
    })
    expect(result.kind).not.toBe('titleLink')
  })

  it('builds a YouTube title link when a video id is known', () => {
    const result = resolveWatchHandoff({
      providerId: 192,
      platform: 'phone',
      serviceTitleId: 'dQw4w9WgXcQ',
      isPackageInstalled: true,
    })
    expect(result).toEqual({
      kind: 'titleLink',
      url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    })
  })
})
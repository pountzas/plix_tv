import { describe, expect, it, vi } from 'vitest'
import {
  browseUrlFromHandoff,
  openWatchHandoffInBrowser,
  resolveDesktopWatchHandoff,
} from './watchHandoff'

const TMDB_HEAT_WATCH = 'https://www.themoviedb.org/movie/949-watch?locale=GR'

describe('resolveDesktopWatchHandoff', () => {
  it('opens the TMDB watch URL when no service title id exists', () => {
    const result = resolveDesktopWatchHandoff({
      providerId: 8,
      tmdbWatchUrl: TMDB_HEAT_WATCH,
    })
    expect(result).toEqual({
      kind: 'tmdbWatchUrl',
      url: TMDB_HEAT_WATCH,
    })
  })

  it('does not return a library playback URL', () => {
    const url = browseUrlFromHandoff(
      resolveDesktopWatchHandoff({
        providerId: 8,
        tmdbWatchUrl: TMDB_HEAT_WATCH,
      }),
    )
    expect(url).toContain('themoviedb.org')
    expect(url).not.toContain('/stream/')
  })
})

describe('openWatchHandoffInBrowser', () => {
  it('delegates to the external opener without starting local playback', async () => {
    const openExternal = vi.fn().mockResolvedValue(undefined)
    await openWatchHandoffInBrowser(
      { kind: 'tmdbWatchUrl', url: TMDB_HEAT_WATCH },
      openExternal,
    )
    expect(openExternal).toHaveBeenCalledWith(TMDB_HEAT_WATCH)
  })

  it('throws when the handoff cannot be opened in a browser', async () => {
    const openExternal = vi.fn()
    await expect(
      openWatchHandoffInBrowser({ kind: 'unavailable' }, openExternal),
    ).rejects.toThrow('not available')
    expect(openExternal).not.toHaveBeenCalled()
  })
})
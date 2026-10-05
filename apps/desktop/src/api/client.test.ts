import { afterEach, describe, expect, it, vi } from 'vitest'
import { createClient } from './client'

describe('PlixClient', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('listLibraries', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => [
          { id: '1', name: 'Films', kind: 'movies', path: 'C:/M' },
        ],
      }),
    )

    const client = createClient('http://127.0.0.1:32400')
    const libraries = await client.listLibraries()

    expect(libraries[0].name).toBe('Films')
  })

  it('createLibrary', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          id: '1',
          name: 'Films',
          kind: 'movies',
          path: 'C:/M',
        }),
      }),
    )

    const client = createClient('http://127.0.0.1:32400')
    const library = await client.createLibrary({
      name: 'Films',
      kind: 'movies',
      path: 'C:/M',
    })

    expect(library.name).toBe('Films')
    expect(library.kind).toBe('movies')
  })

  it('listMovies', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => [
          {
            id: 'movie-heat',
            title: 'Heat',
            year: 1995,
            libraryId: 'lib-1',
          },
        ],
      }),
    )

    const client = createClient('http://127.0.0.1:32400')
    const movies = await client.listMovies()

    expect(movies[0].title).toBe('Heat')
  })

  it('createPlaybackSession', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          mode: 'direct_play',
          url: '/stream/abc',
          reason: null,
        }),
      }),
    )

    const client = createClient('http://127.0.0.1:32400')
    const session = await client.createPlaybackSession({
      mediaId: 'abc',
      mediaKind: 'movie',
    })

    expect(session.mode).toBe('direct_play')
    expect(session.url).toBe('/stream/abc')
  })

  it('startPairing', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        pin: '654321',
        expiresAt: '2026-10-05T12:00:00Z',
      }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const client = createClient('http://127.0.0.1:32400')
    const result = await client.startPairing()

    expect(result.pin).toBe('654321')
    expect(fetchMock).toHaveBeenCalledWith(
      'http://127.0.0.1:32400/api/pairing/start',
      { method: 'POST' },
    )
  })
})

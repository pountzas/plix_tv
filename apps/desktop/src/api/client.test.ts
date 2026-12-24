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
          {
            id: '1',
            name: 'Films',
            kind: 'movies',
            path: '/media',
            hidden: false,
          },
        ],
      }),
    )

    const client = createClient('http://127.0.0.1:32400')
    const libraries = await client.listLibraries()

    expect(libraries[0].name).toBe('Films')
  })

  it('patchLibrary', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          id: 'lib-tv',
          name: 'Series',
          kind: 'tv',
          path: '/tv',
          hidden: true,
        }),
      }),
    )

    const client = createClient('http://127.0.0.1:32400')
    const library = await client.patchLibrary('lib-tv', { hidden: true })

    expect(library.hidden).toBe(true)
    expect(fetch).toHaveBeenCalledWith(
      'http://127.0.0.1:32400/api/libraries/lib-tv',
      {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ hidden: true }),
      },
    )
  })

  it('createGreekFreeTvLibrary', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          id: 'lib-gftv',
          name: 'Greek free TV',
          kind: 'greekFreeTv',
          path: '',
          hidden: false,
          enabledChannels: ['mega', 'open'],
        }),
      }),
    )

    const client = createClient('http://127.0.0.1:32400')
    const library = await client.createLibrary({
      name: 'Greek free TV',
      kind: 'greekFreeTv',
      enabledChannels: ['mega', 'open'],
    })

    expect(library.kind).toBe('greekFreeTv')
    expect(fetch).toHaveBeenCalledWith(
      'http://127.0.0.1:32400/api/libraries',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'Greek free TV',
          kind: 'greekFreeTv',
          enabledChannels: ['mega', 'open'],
        }),
      },
    )
  })

  it('updateGreekFreeTvLibrary', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          id: 'lib-gftv',
          name: 'GR TV',
          kind: 'greekFreeTv',
          path: '',
          hidden: false,
          enabledChannels: ['mega'],
        }),
      }),
    )

    const client = createClient('http://127.0.0.1:32400')
    await client.updateGreekFreeTvLibrary('lib-gftv', {
      name: 'GR TV',
      enabledChannels: ['mega'],
    })

    expect(fetch).toHaveBeenCalledWith(
      'http://127.0.0.1:32400/api/libraries/lib-gftv',
      {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          name: 'GR TV',
          enabledChannels: ['mega'],
        }),
      },
    )
  })

  it('deleteLibrary', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
      }),
    )

    const client = createClient('http://127.0.0.1:32400')
    await client.deleteLibrary('lib-gftv')

    expect(fetch).toHaveBeenCalledWith(
      'http://127.0.0.1:32400/api/libraries/lib-gftv',
      { method: 'DELETE' },
    )
  })

  it('listLibraries passes watch region', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => [],
      }),
    )

    const client = createClient('http://127.0.0.1:32400')
    await client.listLibraries('gr')

    expect(fetch).toHaveBeenCalledWith(
      'http://127.0.0.1:32400/api/libraries?region=GR',
    )
  })

  it('listGreekFreeTvChannels passes watch region', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => [],
      }),
    )

    const client = createClient('http://127.0.0.1:32400')
    await client.listGreekFreeTvChannels('gr')

    expect(fetch).toHaveBeenCalledWith(
      'http://127.0.0.1:32400/api/greek-free-tv/channels?region=GR',
    )
  })

  it('putOfficialPageProgress sends opened body', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
      }),
    )

    const client = createClient('http://127.0.0.1:32400')
    await client.putOfficialPageProgress('gftv:abc', { opened: true })

    expect(fetch).toHaveBeenCalledWith(
      'http://127.0.0.1:32400/api/progress/gftv%3Aabc',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({ opened: true }),
      }),
    )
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
          path: '/media',
          hidden: false,
        }),
      }),
    )

    const client = createClient('http://127.0.0.1:32400')
    const library = await client.createLibrary({
      name: 'Films',
      kind: 'movies',
      path: '/media',
    })

    expect(library.name).toBe('Films')
    expect(library.kind).toBe('movies')
  })

  it('listMemories', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => [
          {
            id: 'mem-1',
            libraryId: 'lib-mem',
            path: '/pics/a.jpg',
            mediaKind: 'photo',
          },
        ],
      }),
    )

    const client = createClient('http://127.0.0.1:32400')
    const memories = await client.listMemories()

    expect(memories[0]?.mediaKind).toBe('photo')
    expect(fetch).toHaveBeenCalledWith(
      'http://127.0.0.1:32400/api/memories?limit=100&offset=0',
    )
  })

  it('listMemories loads two paginated requests', async () => {
    const photo = {
      id: 'mem-1',
      libraryId: 'lib-mem',
      path: '/pics/a.jpg',
      mediaKind: 'photo' as const,
    }
    const firstPage = Array.from({ length: 100 }, (_, index) => ({
      ...photo,
      id: `mem-${index}`,
    }))
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (url: string) => {
        if (url.endsWith('offset=0')) {
          return { ok: true, json: async () => firstPage }
        }
        if (url.endsWith('offset=100')) {
          return { ok: true, json: async () => [{ ...photo, id: 'mem-100' }] }
        }
        throw new Error(`unexpected url ${url}`)
      }),
    )

    const client = createClient('http://127.0.0.1:32400')
    const memories = await client.listMemories()

    expect(memories).toHaveLength(101)
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(fetch).toHaveBeenNthCalledWith(
      2,
      'http://127.0.0.1:32400/api/memories?limit=100&offset=100',
    )
  })

  it('listMemories stops on legacy oversized response', async () => {
    const legacyPage = Array.from({ length: 150 }, (_, index) => ({
      id: `mem-${index}`,
      libraryId: 'lib-mem',
      path: `/pics/${index}.jpg`,
      mediaKind: 'photo' as const,
    }))
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => legacyPage,
      }),
    )

    const client = createClient('http://127.0.0.1:32400')
    const memories = await client.listMemories()

    expect(memories).toHaveLength(150)
    expect(fetch).toHaveBeenCalledTimes(1)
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

  it('getMovie', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          id: 'movie-heat',
          title: 'Heat',
          year: 1995,
          libraryId: 'lib-1',
          fileName: 'Heat (1995).mkv',
          path: 'C:\\Media\\Movies\\Heat (1995).mkv',
          durationMs: 10_200_000,
          video: { codec: 'h264', width: 1920, height: 1080 },
          audioTracks: [
            { index: 1, codec: 'ac3', language: 'eng', channels: 6 },
          ],
          subtitleTracks: [],
          progressMs: 6_312_000,
          watched: false,
        }),
      }),
    )

    const client = createClient('http://127.0.0.1:32400')
    const movie = await client.getMovie('movie-heat')

    expect(movie.title).toBe('Heat')
    expect(movie.path).toContain('Heat (1995).mkv')
    expect(fetch).toHaveBeenCalledWith(
      'http://127.0.0.1:32400/api/movies/movie-heat',
    )
  })

  it('listMovieVersions', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => [
          {
            id: 'file-2160',
            label: '2160p',
            height: 2160,
            edition: null,
            fileName: 'Heat (1995) 2160p.mkv',
          },
        ],
      }),
    )

    const client = createClient('http://127.0.0.1:32400')
    const versions = await client.listMovieVersions('movie-heat')

    expect(versions).toHaveLength(1)
    expect(versions[0]?.id).toBe('file-2160')
    expect(fetch).toHaveBeenCalledWith(
      'http://127.0.0.1:32400/api/movies/movie-heat/versions',
    )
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

  it('listArtists', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [{ id: 'ar-1', name: 'Miles' }],
    })
    vi.stubGlobal('fetch', fetchMock)

    const client = createClient('http://127.0.0.1:32400')
    const artists = await client.listArtists()

    expect(artists).toEqual([{ id: 'ar-1', name: 'Miles' }])
    expect(fetchMock).toHaveBeenCalledWith(
      'http://127.0.0.1:32400/api/music/artists',
    )
  })

  it('listAlbums', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [{ id: 'al-1', artistId: 'ar-1', name: 'Kind of Blue' }],
    })
    vi.stubGlobal('fetch', fetchMock)

    const client = createClient('http://127.0.0.1:32400')
    const albums = await client.listAlbums()

    expect(albums).toEqual([
      { id: 'al-1', artistId: 'ar-1', name: 'Kind of Blue' },
    ])
    expect(fetchMock).toHaveBeenCalledWith(
      'http://127.0.0.1:32400/api/music/albums',
    )
  })

  it('getShow', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        id: 'show-bear',
        title: 'The Bear',
        libraryId: 'lib-tv',
        posterUrl: '/images/show-bear',
        seasonCount: 2,
        episodeCount: 18,
        expectedEpisodeCount: 18,
        seasons: [
          { seasonNumber: 1, episodeCount: 8, expectedEpisodeCount: 8 },
          { seasonNumber: 2, episodeCount: 10, expectedEpisodeCount: 10 },
        ],
        resumeEpisodeId: 'ep-s2e4',
      }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const client = createClient('http://127.0.0.1:32400')
    const show = await client.getShow('show-bear')

    expect(show.title).toBe('The Bear')
    expect(show.seasons).toHaveLength(2)
    expect(show.resumeEpisodeId).toBe('ep-s2e4')
    expect(fetchMock).toHaveBeenCalledWith(
      'http://127.0.0.1:32400/api/shows/show-bear',
    )
  })

  it('listShowEpisodes', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [
        {
          id: 'ep-s2e4',
          seasonNumber: 2,
          episodeNumber: 4,
          title: 'Forks',
          missing: false,
          progressMs: 90_000,
          watched: false,
          durationMs: 3_600_000,
        },
      ],
    })
    vi.stubGlobal('fetch', fetchMock)

    const client = createClient('http://127.0.0.1:32400')
    const episodes = await client.listShowEpisodes('show/bear')

    expect(episodes[0].title).toBe('Forks')
    expect(episodes[0].progressMs).toBe(90_000)
    expect(fetchMock).toHaveBeenCalledWith(
      'http://127.0.0.1:32400/api/shows/show%2Fbear/episodes',
    )
  })

  it('listShows', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [
        {
          id: 'show-1',
          title: 'Severance',
          libraryId: 'lib-tv',
          posterUrl: null,
          seasonCount: 2,
          episodeCount: 18,
        },
      ],
    })
    vi.stubGlobal('fetch', fetchMock)

    const client = createClient('http://127.0.0.1:32400')
    const shows = await client.listShows()

    expect(shows[0].title).toBe('Severance')
    expect(shows[0].seasonCount).toBe(2)
    expect(shows[0].episodeCount).toBe(18)
    expect(fetchMock).toHaveBeenCalledWith(
      'http://127.0.0.1:32400/api/shows',
    )
  })

  it('checkHealth', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true })
    vi.stubGlobal('fetch', fetchMock)

    const client = createClient('http://127.0.0.1:32400')
    const healthy = await client.checkHealth()

    expect(healthy).toBe(true)
    expect(fetchMock).toHaveBeenCalledWith('http://127.0.0.1:32400/health')
  })

  it('getContinueWatching throws when the response is not ok', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 503,
      }),
    )

    const client = createClient('http://127.0.0.1:32400')
    await expect(client.getContinueWatching()).rejects.toThrow(
      'getContinueWatching failed: 503',
    )
  })

  it('getContinueWatching', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [
        {
          mediaId: 'movie-heat',
          mediaKind: 'movie',
          title: 'Heat',
          positionMs: 6_312_000,
          durationMs: 10_800_000,
          posterUrl: '/images/heat',
        },
      ],
    })
    vi.stubGlobal('fetch', fetchMock)

    const client = createClient('http://127.0.0.1:32400')
    const items = await client.getContinueWatching()

    expect(items[0].title).toBe('Heat')
    expect(items[0].positionMs).toBe(6_312_000)
    expect(fetchMock).toHaveBeenCalledWith(
      'http://127.0.0.1:32400/api/continue-watching',
    )
  })

  it('listTracks', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [
        {
          id: 'tr-1',
          libraryId: 'lib-1',
          artistId: 'ar-1',
          albumId: 'al-1',
          title: 'So What',
          trackNumber: 1,
          path: '/music/so-what.flac',
        },
      ],
    })
    vi.stubGlobal('fetch', fetchMock)

    const client = createClient('http://127.0.0.1:32400')
    const tracks = await client.listTracks()

    expect(tracks[0].title).toBe('So What')
    expect(fetchMock).toHaveBeenCalledWith(
      'http://127.0.0.1:32400/api/music/tracks',
    )
  })

  it('listDevices', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [
        {
          id: 'dev-1',
          name: 'Pixel 8',
          kind: 'phone',
          lastSeenAt: 1_700_000_000_000,
          isAdmin: false,
          maxPegi: 12,
        },
      ],
    })
    vi.stubGlobal('fetch', fetchMock)

    const client = createClient('http://127.0.0.1:32400')
    const devices = await client.listDevices()

    expect(devices[0].name).toBe('Pixel 8')
    expect(fetchMock).toHaveBeenCalledWith(
      'http://127.0.0.1:32400/api/devices',
    )
  })

  it('patchDeviceAdmin', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 204 })
    vi.stubGlobal('fetch', fetchMock)

    const client = createClient('http://127.0.0.1:32400')
    await client.patchDeviceAdmin('dev-1', true)

    expect(fetchMock).toHaveBeenCalledWith(
      'http://127.0.0.1:32400/api/devices/dev-1/admin',
      {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ isAdmin: true }),
      },
    )
  })

  it('patchDeviceParentalLimit', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 204 })
    vi.stubGlobal('fetch', fetchMock)

    const client = createClient('http://127.0.0.1:32400')
    await client.patchDeviceParentalLimit('dev-1', 16)

    expect(fetchMock).toHaveBeenCalledWith(
      'http://127.0.0.1:32400/api/devices/dev-1/parental-limit',
      {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ maxPegi: 16 }),
      },
    )
  })

  it('deleteDevice', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 204 })
    vi.stubGlobal('fetch', fetchMock)

    const client = createClient('http://127.0.0.1:32400')
    await client.deleteDevice('dev-1')

    expect(fetchMock).toHaveBeenCalledWith(
      'http://127.0.0.1:32400/api/devices/dev-1',
      { method: 'DELETE' },
    )
  })

  it('getServerInfo', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        name: 'NIKOS-PC',
        version: '0.4.0',
        apiVersion: '0.3.0-slice3',
      }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const client = createClient('http://127.0.0.1:32400')
    const info = await client.getServerInfo()

    expect(info.name).toBe('NIKOS-PC')
    expect(fetchMock).toHaveBeenCalledWith(
      'http://127.0.0.1:32400/api/server',
    )
  })

  it('getMovieWatchProviders passes region query default GR', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        region: 'GR',
        providers: [],
      }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const client = createClient('http://127.0.0.1:32400')
    await client.getMovieWatchProviders('movie-heat', 'GR')

    expect(fetchMock).toHaveBeenCalledWith(
      'http://127.0.0.1:32400/api/movies/movie-heat/watch-providers?region=GR',
    )
  })

  it('getShowWatchProviders omits region query when not provided', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        region: 'GR',
        providers: [],
      }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const client = createClient('http://127.0.0.1:32400')
    await client.getShowWatchProviders('show-bear')

    expect(fetchMock).toHaveBeenCalledWith(
      'http://127.0.0.1:32400/api/shows/show-bear/watch-providers',
    )
  })

  it('getLibraryScanStatus', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        state: 'scanning',
        filesSeen: 4,
        filesTotal: 12,
      }),
    })
    vi.stubGlobal('fetch', fetchMock)

    const client = createClient('http://127.0.0.1:32400')
    const status = await client.getLibraryScanStatus('lib-films')

    expect(status.state).toBe('scanning')
    expect(status.filesSeen).toBe(4)
    expect(status.filesTotal).toBe(12)
    expect(fetchMock).toHaveBeenCalledWith(
      'http://127.0.0.1:32400/api/libraries/lib-films/scan',
    )
  })
})

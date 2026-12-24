import { expect, test, vi } from 'vitest'
import { createClient } from './client'
import * as pinnedTransport from './pinnedTransport'

function fetchRequestUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') {
    return input
  }
  if (input instanceof URL) {
    return input.href
  }
  return input.url
}

function fetchRequestBodyJson(body: BodyInit | null | undefined): unknown {
  if (body == null) {
    return null
  }
  if (typeof body === 'string') {
    return JSON.parse(body) as unknown
  }
  throw new Error('Unexpected fetch body type in test')
}

test('completePairing stores token from JSON', async () => {
  const fetchImpl = async () =>
    new Response(JSON.stringify({ deviceId: 'dev1', token: 'tok_abc' }), { status: 200 })
  const client = createClient({ baseUrl: 'http://192.168.1.5:32400', fetchImpl, token: null })
  const result = await client.completePairing({
    pin: '123456',
    deviceName: 'Pixel',
    deviceKind: 'phone',
  })
  expect(result.token).toBe('tok_abc')
})

test('listMovies on https uses pinned native transport', async () => {
  const pinnedFetch = vi.fn(async () => new Response('[]', { status: 200 }))
  vi.spyOn(pinnedTransport, 'createPinnedNativeFetch').mockReturnValue(pinnedFetch)
  const client = createClient({
    baseUrl: 'https://192.168.1.5:32400',
    token: 'tok_abc',
    certSha256: 'a'.repeat(64),
  })
  await client.listMovies()
  expect(pinnedFetch).toHaveBeenCalled()
})

test('listMovies sends Authorization Bearer tok_abc', async () => {
  let authHeader: string | null = null
  const fetchImpl: typeof fetch = async (_input, init) => {
    const headers = new Headers(init?.headers)
    authHeader = headers.get('Authorization')
    return new Response(
      JSON.stringify([
        { id: 'm1', title: 'Heat', year: 1995, libraryId: 'lib1' },
      ]),
      { status: 200 },
    )
  }
  const client = createClient({
    baseUrl: 'http://192.168.1.5:32400',
    fetchImpl,
    token: 'tok_abc',
  })
  await client.listMovies()
  expect(authHeader).toBe('Bearer tok_abc')
})

test('putProgress PUTs positionMs JSON with bearer', async () => {
  let method: string | undefined
  let url = ''
  let body: unknown = null
  let authHeader: string | null = null
  const fetchImpl: typeof fetch = async (input, init) => {
    method = init?.method
    url = fetchRequestUrl(input)
    body = fetchRequestBodyJson(init?.body)
    authHeader = new Headers(init?.headers).get('Authorization')
    return new Response(null, { status: 204 })
  }
  const client = createClient({
    baseUrl: 'http://192.168.1.5:32400',
    fetchImpl,
    token: 'tok_abc',
  })
  await client.putProgress('movie-1', 12000)
  expect(method).toBe('PUT')
  expect(url).toBe('http://192.168.1.5:32400/api/progress/movie-1')
  expect(body).toEqual({ positionMs: 12000 })
  expect(authHeader).toBe('Bearer tok_abc')
})

test('getProgress returns positionMs on 200', async () => {
  const fetchImpl: typeof fetch = async () =>
    new Response(JSON.stringify({ positionMs: 4500 }), { status: 200 })
  const client = createClient({
    baseUrl: 'http://192.168.1.5:32400',
    fetchImpl,
    token: 'tok_abc',
  })
  const position = await client.getProgress('movie-1')
  expect(position).toBe(4500)
})

test('getSessionPosition GETs the session position and returns positionMs', async () => {
  let url = ''
  let authHeader: string | null = null
  const fetchImpl: typeof fetch = async (input, init) => {
    url = fetchRequestUrl(input)
    authHeader = new Headers(init?.headers).get('Authorization')
    return new Response(JSON.stringify({ positionMs: 42000 }), { status: 200 })
  }
  const client = createClient({
    baseUrl: 'http://192.168.1.5:32400',
    fetchImpl,
    token: 'tok_abc',
  })
  const position = await client.getSessionPosition('sess-1')
  expect(url).toBe('http://192.168.1.5:32400/api/playback/sess-1/position')
  expect(authHeader).toBe('Bearer tok_abc')
  expect(position).toBe(42000)
})

test('getSessionPosition returns null on 404', async () => {
  const fetchImpl: typeof fetch = async () => new Response(null, { status: 404 })
  const client = createClient({
    baseUrl: 'http://192.168.1.5:32400',
    fetchImpl,
    token: 'tok_abc',
  })
  expect(await client.getSessionPosition('sess-missing')).toBeNull()
})

test('getProgress returns null on 404', async () => {
  const fetchImpl: typeof fetch = async () => new Response(null, { status: 404 })
  const client = createClient({
    baseUrl: 'http://192.168.1.5:32400',
    fetchImpl,
    token: 'tok_abc',
  })
  const position = await client.getProgress('movie-missing')
  expect(position).toBeNull()
})

test('createPlaybackSession POSTs with bearer', async () => {
  let method: string | undefined
  let url = ''
  let body: unknown = null
  let authHeader: string | null = null
  const fetchImpl: typeof fetch = async (input, init) => {
    method = init?.method
    url = fetchRequestUrl(input)
    body = fetchRequestBodyJson(init?.body)
    authHeader = new Headers(init?.headers).get('Authorization')
    return new Response(
      JSON.stringify({
        mode: 'direct_play',
        url: 'http://192.168.1.5:32400/media/m1',
        reason: null,
      }),
      { status: 200 },
    )
  }
  const client = createClient({
    baseUrl: 'http://192.168.1.5:32400',
    fetchImpl,
    token: 'tok_abc',
  })
  const session = await client.createPlaybackSession({
    mediaId: 'm1',
    mediaKind: 'movie',
  })
  expect(method).toBe('POST')
  expect(url).toBe('http://192.168.1.5:32400/api/playback/session')
  expect(body).toEqual({ mediaId: 'm1', mediaKind: 'movie' })
  expect(authHeader).toBe('Bearer tok_abc')
  expect(session.mode).toBe('direct_play')
})

test('listDevices GETs with bearer', async () => {
  let url = ''
  let authHeader: string | null = null
  const fetchImpl: typeof fetch = async (input, init) => {
    url = fetchRequestUrl(input)
    authHeader = new Headers(init?.headers).get('Authorization')
    return new Response(
      JSON.stringify([
        { id: 'phone-1', name: 'Pixel', kind: 'phone' },
        { id: 'tv-1', name: 'Living room', kind: 'tv' },
      ]),
      { status: 200 },
    )
  }
  const client = createClient({
    baseUrl: 'http://192.168.1.5:32400',
    fetchImpl,
    token: 'tok_abc',
  })
  const devices = await client.listDevices()
  expect(url).toBe('http://192.168.1.5:32400/api/devices')
  expect(authHeader).toBe('Bearer tok_abc')
  expect(devices.map((device) => device.kind)).toEqual(['phone', 'tv'])
})

test('sendPlaybackCommand POSTs Pause JSON', async () => {
  let method: string | undefined
  let url = ''
  let body: unknown = null
  const fetchImpl: typeof fetch = async (input, init) => {
    method = init?.method
    url = fetchRequestUrl(input)
    body = fetchRequestBodyJson(init?.body)
    return new Response(null, { status: 204 })
  }
  const client = createClient({
    baseUrl: 'http://192.168.1.5:32400',
    fetchImpl,
    token: 'tok_abc',
  })
  await client.sendPlaybackCommand('sess-1', { type: 'Pause' })
  expect(method).toBe('POST')
  expect(url).toBe('http://192.168.1.5:32400/api/playback/sess-1/command')
  expect(body).toEqual({ type: 'Pause' })
})

test('createPlaybackSession sends targetDeviceId', async () => {
  let body: unknown = null
  const fetchImpl: typeof fetch = async (_input, init) => {
    body = fetchRequestBodyJson(init?.body)
    return new Response(
      JSON.stringify({
        mode: 'direct_play',
        url: '/stream/m1',
        reason: null,
        sessionId: 'sess-1',
      }),
      { status: 200 },
    )
  }
  const client = createClient({
    baseUrl: 'http://192.168.1.5:32400',
    fetchImpl,
    token: 'tok_abc',
  })
  const session = await client.createPlaybackSession({
    mediaId: 'm1',
    mediaKind: 'movie',
    targetDeviceId: 'tv-1',
  })
  expect(body).toEqual({
    mediaId: 'm1',
    mediaKind: 'movie',
    targetDeviceId: 'tv-1',
  })
  expect(session.sessionId).toBe('sess-1')
})

test('listShows GETs /api/shows and returns the show array', async () => {
  let url = ''
  let authHeader: string | null = null
  const fetchImpl: typeof fetch = async (input, init) => {
    url = fetchRequestUrl(input)
    authHeader = new Headers(init?.headers).get('Authorization')
    return new Response(
      JSON.stringify([
        {
          id: 'show-bear',
          title: 'The Bear',
          libraryId: 'lib-tv',
          posterUrl: '/images/show-bear',
        },
      ]),
      { status: 200 },
    )
  }
  const client = createClient({
    baseUrl: 'http://192.168.1.5:32400',
    fetchImpl,
    token: 'tok_abc',
  })
  const shows = await client.listShows()
  expect(url).toBe('http://192.168.1.5:32400/api/shows')
  expect(authHeader).toBe('Bearer tok_abc')
  expect(shows).toEqual([
    {
      id: 'show-bear',
      title: 'The Bear',
      libraryId: 'lib-tv',
      posterUrl: '/images/show-bear',
    },
  ])
})

test('getMovie GETs movie detail with playback metadata', async () => {
  let url = ''
  let authHeader: string | null = null
  const fetchImpl: typeof fetch = async (input, init) => {
    url = fetchRequestUrl(input)
    authHeader = new Headers(init?.headers).get('Authorization')
    return new Response(
      JSON.stringify({
        id: 'm-heat',
        title: 'Heat',
        year: 1995,
        libraryId: 'lib-movies',
        fileName: 'Heat (1995).mkv',
        durationMs: 10_200_000,
        video: { codec: 'h264', width: 1920, height: 1080 },
        audioTracks: [{ index: 1, codec: 'ac3', language: 'eng', channels: 6 }],
        subtitleTracks: [{ index: 2, language: 'ell', codec: 'subrip' }],
        progressMs: 6_312_000,
        watched: false,
      }),
      { status: 200 },
    )
  }
  const client = createClient({
    baseUrl: 'http://192.168.1.5:32400',
    fetchImpl,
    token: 'tok_abc',
  })
  const movie = await client.getMovie('m/heat')
  expect(url).toBe('http://192.168.1.5:32400/api/movies/m%2Fheat')
  expect(authHeader).toBe('Bearer tok_abc')
  expect(movie.fileName).toBe('Heat (1995).mkv')
  expect(movie.progressMs).toBe(6_312_000)
})

test('listMovieVersions GETs alternate files for a movie', async () => {
  let url = ''
  let authHeader: string | null = null
  const fetchImpl: typeof fetch = async (input, init) => {
    url = fetchRequestUrl(input)
    authHeader = new Headers(init?.headers).get('Authorization')
    return new Response(
      JSON.stringify([
        {
          id: 'file-4k',
          label: '2160p',
          height: 2160,
          edition: null,
          fileName: 'Heat.2160p.mkv',
        },
        {
          id: 'file-1080',
          label: '1080p',
          height: 1080,
          edition: null,
          fileName: 'Heat (1995).mkv',
        },
      ]),
      { status: 200 },
    )
  }
  const client = createClient({
    baseUrl: 'http://192.168.1.5:32400',
    fetchImpl,
    token: 'tok_abc',
  })
  const versions = await client.listMovieVersions('m-heat')
  expect(url).toBe('http://192.168.1.5:32400/api/movies/m-heat/versions')
  expect(authHeader).toBe('Bearer tok_abc')
  expect(versions).toHaveLength(2)
  expect(versions[0]?.id).toBe('file-4k')
})

test('listEpisodeVersions GETs alternate files for an episode', async () => {
  let url = ''
  const fetchImpl: typeof fetch = async (input) => {
    url = fetchRequestUrl(input)
    return new Response(JSON.stringify([]), { status: 200 })
  }
  const client = createClient({
    baseUrl: 'http://192.168.1.5:32400',
    fetchImpl,
    token: 'tok_abc',
  })
  await client.listEpisodeVersions('ep-1')
  expect(url).toBe('http://192.168.1.5:32400/api/episodes/ep-1/versions')
})

test('listLibraries sends Authorization bearer', async () => {
  let authHeader: string | null = null
  const fetchImpl: typeof fetch = async (_input, init) => {
    authHeader = new Headers(init?.headers).get('Authorization')
    return new Response(
      JSON.stringify([
        { id: 'lib-movies', name: 'Movies', kind: 'movies', path: 'C:/Movies' },
      ]),
      { status: 200 },
    )
  }
  const client = createClient({
    baseUrl: 'http://192.168.1.5:32400',
    fetchImpl,
    token: 'tok_abc',
  })
  const libraries = await client.listLibraries()
  expect(authHeader).toBe('Bearer tok_abc')
  expect(libraries[0]?.name).toBe('Movies')
})

test('listMemories sends Authorization bearer', async () => {
  let url = ''
  let authHeader: string | null = null
  const fetchImpl: typeof fetch = async (input, init) => {
    url = fetchRequestUrl(input)
    authHeader = new Headers(init?.headers).get('Authorization')
    return new Response(
      JSON.stringify([
        {
          id: 'mem-holiday',
          libraryId: 'lib-mem',
          path: '/photos/holiday.jpg',
          mediaKind: 'photo',
          takenAt: '2026-11-28T14:30:00Z',
        },
      ]),
      { status: 200 },
    )
  }
  const client = createClient({
    baseUrl: 'http://192.168.1.5:32400',
    fetchImpl,
    token: 'tok_abc',
  })
  const items = await client.listMemories()
  expect(url).toBe(
    'http://192.168.1.5:32400/api/memories?limit=100&offset=0',
  )
  expect(authHeader).toBe('Bearer tok_abc')
  expect(items[0]?.mediaKind).toBe('photo')
})

test('listMemories fetches second page when first page is full', async () => {
  const photo = {
    id: 'mem-holiday',
    libraryId: 'lib-mem',
    path: '/photos/holiday.jpg',
    mediaKind: 'photo' as const,
  }
  const urls: string[] = []
  const firstPage = Array.from({ length: 100 }, (_, index) => ({
    ...photo,
    id: `mem-${index}`,
  }))
  const fetchImpl: typeof fetch = async (input) => {
    urls.push(fetchRequestUrl(input))
    if (urls.length === 1) {
      return new Response(JSON.stringify(firstPage), { status: 200 })
    }
    return new Response(JSON.stringify([{ ...photo, id: 'mem-100' }]), {
      status: 200,
    })
  }
  const client = createClient({
    baseUrl: 'http://192.168.1.5:32400',
    fetchImpl,
    token: 'tok_abc',
  })
  const items = await client.listMemories()
  expect(items).toHaveLength(101)
  expect(urls).toEqual([
    'http://192.168.1.5:32400/api/memories?limit=100&offset=0',
    'http://192.168.1.5:32400/api/memories?limit=100&offset=100',
  ])
})

test('listMemories treats legacy oversized page as the full list', async () => {
  const legacy = Array.from({ length: 150 }, (_, index) => ({
    id: `mem-${index}`,
    libraryId: 'lib-mem',
    path: `/photos/${index}.jpg`,
    mediaKind: 'photo' as const,
  }))
  let calls = 0
  const fetchImpl: typeof fetch = async () => {
    calls += 1
    return new Response(JSON.stringify(legacy), { status: 200 })
  }
  const client = createClient({
    baseUrl: 'http://192.168.1.5:32400',
    fetchImpl,
    token: 'tok_abc',
  })
  const items = await client.listMemories()
  expect(items).toHaveLength(150)
  expect(calls).toBe(1)
})

test('getShow GETs show detail with seasons and resume episode', async () => {
  let url = ''
  let authHeader: string | null = null
  const fetchImpl: typeof fetch = async (input, init) => {
    url = fetchRequestUrl(input)
    authHeader = new Headers(init?.headers).get('Authorization')
    return new Response(
      JSON.stringify({
        id: 'show-bear',
        title: 'The Bear',
        libraryId: 'lib-tv',
        posterUrl: '/images/show-bear',
        seasonCount: 2,
        episodeCount: 4,
        expectedEpisodeCount: 4,
        seasons: [
          { seasonNumber: 1, episodeCount: 2, expectedEpisodeCount: 2 },
          { seasonNumber: 2, episodeCount: 2, expectedEpisodeCount: 2 },
        ],
        resumeEpisodeId: 'ep-s2e4',
      }),
      { status: 200 },
    )
  }
  const client = createClient({
    baseUrl: 'http://192.168.1.5:32400',
    fetchImpl,
    token: 'tok_abc',
  })
  const show = await client.getShow('show/bear')
  expect(url).toBe('http://192.168.1.5:32400/api/shows/show%2Fbear')
  expect(authHeader).toBe('Bearer tok_abc')
  expect(show.resumeEpisodeId).toBe('ep-s2e4')
  expect(show.seasons).toHaveLength(2)
})

test('listShowEpisodes GETs episodes for a show', async () => {
  let url = ''
  let authHeader: string | null = null
  const fetchImpl: typeof fetch = async (input, init) => {
    url = fetchRequestUrl(input)
    authHeader = new Headers(init?.headers).get('Authorization')
    return new Response(
      JSON.stringify([
        {
          id: 'ep-bear-s2e4',
          seasonNumber: 2,
          episodeNumber: 4,
          title: null,
          missing: false,
          progressMs: 90_000,
          watched: false,
          durationMs: 3_600_000,
        },
      ]),
      { status: 200 },
    )
  }
  const client = createClient({
    baseUrl: 'http://192.168.1.5:32400',
    fetchImpl,
    token: 'tok_abc',
  })
  const episodes = await client.listShowEpisodes('show/bear')
  expect(url).toBe('http://192.168.1.5:32400/api/shows/show%2Fbear/episodes')
  expect(authHeader).toBe('Bearer tok_abc')
  expect(episodes).toEqual([
    {
      id: 'ep-bear-s2e4',
      seasonNumber: 2,
      episodeNumber: 4,
      title: null,
      missing: false,
      progressMs: 90_000,
      watched: false,
      durationMs: 3_600_000,
    },
  ])
})

test('listTracks GETs /api/music/tracks and returns the track array', async () => {
  let url = ''
  let authHeader: string | null = null
  const fetchImpl: typeof fetch = async (input, init) => {
    url = fetchRequestUrl(input)
    authHeader = new Headers(init?.headers).get('Authorization')
    return new Response(
      JSON.stringify([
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
      { status: 200 },
    )
  }
  const client = createClient({
    baseUrl: 'http://192.168.1.5:32400',
    fetchImpl,
    token: 'tok_abc',
  })
  const tracks = await client.listTracks()
  expect(url).toBe('http://192.168.1.5:32400/api/music/tracks')
  expect(authHeader).toBe('Bearer tok_abc')
  expect(tracks).toEqual([
    {
      id: 't1',
      libraryId: 'lib-music',
      artistId: 'a1',
      albumId: 'al1',
      title: 'Teardrop',
      trackNumber: 1,
      path: '/music/teardrop.flac',
    },
  ])
})

test('probeServerHealth GETs /health without bearer', async () => {
  let url = ''
  let authHeader: string | null = null
  const fetchImpl: typeof fetch = async (input, init) => {
    url = fetchRequestUrl(input)
    authHeader = new Headers(init?.headers).get('Authorization')
    return new Response(JSON.stringify({ status: 'ok' }), { status: 200 })
  }
  const client = createClient({
    baseUrl: 'http://192.168.1.5:32400',
    fetchImpl,
    token: 'tok_abc',
  })
  const result = await client.probeServerHealth()
  expect(url).toBe('http://192.168.1.5:32400/health')
  expect(authHeader).toBeNull()
  expect(result.online).toBe(true)
  expect(result.latencyMs).not.toBeNull()
})

test('getServerInfo GETs /api/server with bearer', async () => {
  let url = ''
  let authHeader: string | null = null
  const fetchImpl: typeof fetch = async (input, init) => {
    url = fetchRequestUrl(input)
    authHeader = new Headers(init?.headers).get('Authorization')
    return new Response(
      JSON.stringify({
        name: 'NIKOS-PC',
        version: '0.1.0',
        apiVersion: '0.3.0-slice3',
      }),
      { status: 200 },
    )
  }
  const client = createClient({
    baseUrl: 'http://192.168.1.5:32400',
    fetchImpl,
    token: 'tok_abc',
  })
  const info = await client.getServerInfo()
  expect(url).toBe('http://192.168.1.5:32400/api/server')
  expect(authHeader).toBe('Bearer tok_abc')
  expect(info).toEqual({
    name: 'NIKOS-PC',
    version: '0.1.0',
    apiVersion: '0.3.0-slice3',
  })
})

test('getContinueWatching GETs /api/continue-watching with bearer', async () => {
  let url = ''
  let authHeader: string | null = null
  const fetchImpl: typeof fetch = async (input, init) => {
    url = fetchRequestUrl(input)
    authHeader = new Headers(init?.headers).get('Authorization')
    return new Response(
      JSON.stringify([
        {
          mediaId: 'm-heat',
          mediaKind: 'movie',
          title: 'Heat',
          positionMs: 900_000,
          durationMs: 3_600_000,
          posterUrl: '/images/m-heat',
        },
        {
          mediaId: 'ep-bear-s2e4',
          mediaKind: 'episode',
          title: 'Honeydew',
          showTitle: 'The Bear',
          seasonNumber: 2,
          episodeNumber: 4,
          positionMs: 120_000,
          durationMs: 600_000,
          posterUrl: null,
        },
      ]),
      { status: 200 },
    )
  }
  const client = createClient({
    baseUrl: 'http://192.168.1.5:32400',
    fetchImpl,
    token: 'tok_abc',
  })
  const items = await client.getContinueWatching()
  expect(url).toBe('http://192.168.1.5:32400/api/continue-watching')
  expect(authHeader).toBe('Bearer tok_abc')
  expect(items).toHaveLength(2)
  expect(items[0]?.mediaKind).toBe('movie')
  expect(items[1]?.showTitle).toBe('The Bear')
})

test('deleteDevice sends DELETE with bearer', async () => {
  let method: string | undefined
  let url = ''
  let authHeader: string | null = null
  const fetchImpl: typeof fetch = async (input, init) => {
    method = init?.method
    url = fetchRequestUrl(input)
    authHeader = new Headers(init?.headers).get('Authorization')
    return new Response(null, { status: 204 })
  }
  const client = createClient({
    baseUrl: 'http://192.168.1.5:32400',
    fetchImpl,
    token: 'tok_abc',
  })
  await client.deleteDevice('phone-self')
  expect(method).toBe('DELETE')
  expect(url).toBe('http://192.168.1.5:32400/api/devices/phone-self')
  expect(authHeader).toBe('Bearer tok_abc')
})

test('deleteDevice throws PlixHttpError on 401', async () => {
  const fetchImpl: typeof fetch = async () => new Response(null, { status: 401 })
  const client = createClient({
    baseUrl: 'http://192.168.1.5:32400',
    fetchImpl,
    token: 'tok_abc',
  })
  await expect(client.deleteDevice('phone-self')).rejects.toMatchObject({ status: 401 })
})

test('deleteDevice throws PlixHttpError on 404', async () => {
  const fetchImpl: typeof fetch = async () => new Response(null, { status: 404 })
  const client = createClient({
    baseUrl: 'http://192.168.1.5:32400',
    fetchImpl,
    token: 'tok_abc',
  })
  await expect(client.deleteDevice('phone-self')).rejects.toMatchObject({ status: 404 })
})

test('deleteDevice throws PlixHttpError on 500', async () => {
  const fetchImpl: typeof fetch = async () => new Response(null, { status: 500 })
  const client = createClient({
    baseUrl: 'http://192.168.1.5:32400',
    fetchImpl,
    token: 'tok_abc',
  })
  await expect(client.deleteDevice('phone-self')).rejects.toMatchObject({ status: 500 })
})

test('getMovieWatchProviders GETs region query with bearer', async () => {
  let url = ''
  let authHeader: string | null = null
  const fetchImpl: typeof fetch = async (input, init) => {
    url = fetchRequestUrl(input)
    authHeader = new Headers(init?.headers).get('Authorization')
    return new Response(
      JSON.stringify({
        region: 'GR',
        tmdbWatchUrl: 'https://www.themoviedb.org/movie/949-watch?locale=GR',
        justwatchUrl: 'https://www.justwatch.com/gr/movie/heat',
        providers: [
          {
            providerId: 8,
            name: 'Netflix',
            monetization: 'flatrate',
            displayPriority: 1,
            logoUrl: '/images/watch-provider:8',
          },
        ],
      }),
      { status: 200 },
    )
  }
  const client = createClient({
    baseUrl: 'http://192.168.1.5:32400',
    fetchImpl,
    token: 'tok_abc',
  })
  const dto = await client.getMovieWatchProviders('m-heat', 'GR')
  expect(url).toBe(
    'http://192.168.1.5:32400/api/movies/m-heat/watch-providers?region=GR',
  )
  expect(authHeader).toBe('Bearer tok_abc')
  expect(dto.providers[0]?.name).toBe('Netflix')
})

test('getShowWatchProviders GETs show watch providers', async () => {
  let url = ''
  const fetchImpl: typeof fetch = async (input) => {
    url = fetchRequestUrl(input)
    return new Response(
      JSON.stringify({
        region: 'US',
        providers: [],
        justwatchUrl: null,
      }),
      { status: 200 },
    )
  }
  const client = createClient({
    baseUrl: 'http://192.168.1.5:32400',
    fetchImpl,
    token: 'tok_abc',
  })
  const dto = await client.getShowWatchProviders('show/bear', 'US')
  expect(url).toBe(
    'http://192.168.1.5:32400/api/shows/show%2Fbear/watch-providers?region=US',
  )
  expect(dto.region).toBe('US')
  expect(dto.providers).toEqual([])
})

test('deletePlaybackSession sends DELETE', async () => {
  let method: string | undefined
  let url = ''
  const fetchImpl: typeof fetch = async (input, init) => {
    method = init?.method
    url = fetchRequestUrl(input)
    return new Response(null, { status: 204 })
  }
  const client = createClient({
    baseUrl: 'http://192.168.1.5:32400',
    fetchImpl,
    token: 'tok_abc',
  })
  await client.deletePlaybackSession('sess-1')
  expect(method).toBe('DELETE')
  expect(url).toBe('http://192.168.1.5:32400/api/playback/session/sess-1')
})

test('patchDeviceParentalLimit PATCHes maxPegi with bearer', async () => {
  let method: string | undefined
  let url = ''
  let body: unknown = null
  let authHeader: string | null = null
  const fetchImpl: typeof fetch = async (input, init) => {
    method = init?.method
    url = fetchRequestUrl(input)
    body = fetchRequestBodyJson(init?.body)
    authHeader = new Headers(init?.headers).get('Authorization')
    return new Response(null, { status: 204 })
  }
  const client = createClient({
    baseUrl: 'http://192.168.1.5:32400',
    fetchImpl,
    token: 'tok_abc',
  })
  await client.patchDeviceParentalLimit('kid-phone', 16)
  expect(method).toBe('PATCH')
  expect(url).toBe('http://192.168.1.5:32400/api/devices/kid-phone/parental-limit')
  expect(body).toEqual({ maxPegi: 16 })
  expect(authHeader).toBe('Bearer tok_abc')
})

test('listGreekFreeTvChannels requests region query', async () => {
  let url = ''
  const fetchImpl: typeof fetch = async (input) => {
    url = fetchRequestUrl(input)
    return new Response(JSON.stringify([]), { status: 200 })
  }
  const client = createClient({
    baseUrl: 'http://192.168.1.5:32400',
    fetchImpl,
    token: 'tok_abc',
  })
  await client.listGreekFreeTvChannels('gr')
  expect(url).toBe(
    'http://192.168.1.5:32400/api/greek-free-tv/channels?region=GR',
  )
})

test('putOfficialPageProgress PUTs opened body', async () => {
  let method: string | undefined
  let body: unknown = null
  const fetchImpl: typeof fetch = async (input, init) => {
    method = init?.method
    body = fetchRequestBodyJson(init?.body)
    return new Response(null, { status: 204 })
  }
  const client = createClient({
    baseUrl: 'http://192.168.1.5:32400',
    fetchImpl,
    token: 'tok_abc',
  })
  await client.putOfficialPageProgress('gftv:demo', { opened: true })
  expect(method).toBe('PUT')
  expect(body).toEqual({ opened: true })
})

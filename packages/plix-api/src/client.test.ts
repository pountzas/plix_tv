import { expect, test } from 'vitest'
import { createClient } from './client.js'
import { PlixHttpError } from './types.js'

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

test('joins baseUrl and path without duplicate slashes', async () => {
  let url = ''
  const fetchImpl: typeof fetch = async (input) => {
    url = fetchRequestUrl(input)
    return new Response('[]', { status: 200 })
  }
  const client = createClient({
    baseUrl: 'http://127.0.0.1:32400/',
    fetchImpl,
    token: 'tok',
  })
  await client.listMovies()
  expect(url).toBe('http://127.0.0.1:32400/api/movies')
})

test('omits Authorization when token is null', async () => {
  let authHeader: string | null = 'unset'
  const fetchImpl: typeof fetch = async (_input, init) => {
    authHeader = new Headers(init?.headers).get('Authorization')
    return new Response('[]', { status: 200 })
  }
  const client = createClient({
    baseUrl: 'http://127.0.0.1:32400',
    fetchImpl,
    token: null,
  })
  await client.listMovies()
  expect(authHeader).toBeNull()
})

test('sends Bearer when token is set', async () => {
  let authHeader: string | null = null
  const fetchImpl: typeof fetch = async (_input, init) => {
    authHeader = new Headers(init?.headers).get('Authorization')
    return new Response('[]', { status: 200 })
  }
  const client = createClient({
    baseUrl: 'http://127.0.0.1:32400',
    fetchImpl,
    token: 'secret',
  })
  await client.listShows()
  expect(authHeader).toBe('Bearer secret')
})

test('getShow percent-encodes ids with colon and spaces', async () => {
  let url = ''
  const fetchImpl: typeof fetch = async (input) => {
    url = fetchRequestUrl(input)
    return new Response(
      JSON.stringify({
        id: 'tmdb:123:Name With Space',
        title: 'Show',
        libraryId: 'lib',
        expectedEpisodeCount: 0,
        seasons: [],
        resumeEpisodeId: null,
      }),
      { status: 200 },
    )
  }
  const client = createClient({
    baseUrl: 'http://127.0.0.1:32400',
    fetchImpl,
    token: 'tok',
  })
  await client.getShow('tmdb:123:Name With Space')
  expect(url).toBe(
    'http://127.0.0.1:32400/api/shows/tmdb%3A123%3AName%20With%20Space',
  )
})

test('createPlaybackSession JSON includes clientCapabilities', async () => {
  let body: unknown = null
  const fetchImpl: typeof fetch = async (_input, init) => {
    body = fetchRequestBodyJson(init?.body)
    return new Response(
      JSON.stringify({ mode: 'direct_play', url: '/stream/x', reason: null }),
      { status: 200 },
    )
  }
  const client = createClient({
    baseUrl: 'http://127.0.0.1:32400',
    fetchImpl,
    token: 'tok',
  })
  await client.createPlaybackSession({
    mediaId: 'm1',
    mediaKind: 'movie',
    clientCapabilities: {
      video: ['h264'],
      audio: ['aac'],
      containers: ['mp4'],
    },
  })
  expect(body).toEqual({
    mediaId: 'm1',
    mediaKind: 'movie',
    clientCapabilities: {
      video: ['h264'],
      audio: ['aac'],
      containers: ['mp4'],
    },
  })
})

test('throws PlixHttpError on non-OK status', async () => {
  const fetchImpl: typeof fetch = async () =>
    new Response('nope', { status: 503 })
  const client = createClient({
    baseUrl: 'http://127.0.0.1:32400',
    fetchImpl,
    token: 'tok',
  })
  await expect(client.listMovies()).rejects.toBeInstanceOf(PlixHttpError)
  await expect(client.listMovies()).rejects.toMatchObject({ status: 503 })
})

test('getProgress returns null on 404', async () => {
  const fetchImpl: typeof fetch = async () =>
    new Response(null, { status: 404 })
  const client = createClient({
    baseUrl: 'http://127.0.0.1:32400',
    fetchImpl,
    token: 'tok',
  })
  await expect(client.getProgress('missing')).resolves.toBeNull()
})

test('stub createMediaAccessTicket POSTs to ticket route', async () => {
  let url = ''
  let method = ''
  let body: unknown = null
  const fetchImpl: typeof fetch = async (input, init) => {
    url = fetchRequestUrl(input)
    method = init?.method ?? 'GET'
    body = fetchRequestBodyJson(init?.body)
    return new Response(
      JSON.stringify({ ticket: 'tkt-1', expiresAt: '2026-01-01T00:00:00Z' }),
      { status: 200 },
    )
  }
  const client = createClient({
    baseUrl: 'http://127.0.0.1:32400',
    fetchImpl,
    token: 'tok',
  })
  const result = await client.createMediaAccessTicket({
    mediaId: 'm1',
    mediaKind: 'movie',
  })
  expect(method).toBe('POST')
  expect(url).toBe('http://127.0.0.1:32400/api/media/access-ticket')
  expect(body).toEqual({ mediaId: 'm1', mediaKind: 'movie' })
  expect(result.ticket).toBe('tkt-1')
})

test('pollDeviceEvents GETs poll URL with bearer', async () => {
  let url = ''
  let authHeader: string | null = null
  const fetchImpl: typeof fetch = async (input, init) => {
    url = fetchRequestUrl(input)
    authHeader = new Headers(init?.headers).get('Authorization')
    return new Response(JSON.stringify([{ type: 'Pause' }]), { status: 200 })
  }
  const client = createClient({
    baseUrl: 'http://127.0.0.1:32400',
    fetchImpl,
    token: 'tok',
  })
  const events = await client.pollDeviceEvents(
    'http://127.0.0.1:32400/api/devices/dev1/events/poll',
  )
  expect(url).toContain('/events/poll')
  expect(authHeader).toBe('Bearer tok')
  expect(events).toEqual([{ type: 'Pause' }])
})
import { createClient } from '@plix/api'
import { describe, expect, test } from 'vitest'

function fetchRequestUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') {
    return input
  }
  if (input instanceof URL) {
    return input.href
  }
  return input.url
}

describe('show detail API encoding via @plix/api client', () => {
  const showId = 'tmdb:123:Name With Space'
  const mediaId = 'library:1:My Episode Title'

  test('getShow uses encodeURIComponent (%20 not +)', async () => {
    let url = ''
    const fetchImpl: typeof fetch = async (input) => {
      url = fetchRequestUrl(input)
      return new Response(
        JSON.stringify({
          id: showId,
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
    await client.getShow(showId)
    expect(url).toContain('%20')
    expect(url).not.toContain('+')
    expect(url).toBe(
      'http://127.0.0.1:32400/api/shows/tmdb%3A123%3AName%20With%20Space',
    )
  })

  test('listShowEpisodes encodes colons and spaces', async () => {
    let url = ''
    const fetchImpl: typeof fetch = async (input) => {
      url = fetchRequestUrl(input)
      return new Response('[]', { status: 200 })
    }
    const client = createClient({
      baseUrl: 'http://127.0.0.1:32400',
      fetchImpl,
      token: 'tok',
    })
    await client.listShowEpisodes(showId)
    expect(url).toBe(
      'http://127.0.0.1:32400/api/shows/tmdb%3A123%3AName%20With%20Space/episodes',
    )
  })

  test('getProgress encodes media ids', async () => {
    let url = ''
    const fetchImpl: typeof fetch = async (input) => {
      url = fetchRequestUrl(input)
      return new Response(JSON.stringify({ positionMs: 0 }), { status: 200 })
    }
    const client = createClient({
      baseUrl: 'http://127.0.0.1:32400',
      fetchImpl,
      token: 'tok',
    })
    await client.getProgress(mediaId)
    expect(url).toBe(
      'http://127.0.0.1:32400/api/progress/library%3A1%3AMy%20Episode%20Title',
    )
  })
})
import { expect, test } from 'vitest'
import type { PlaybackSessionRequest, PlaybackSessionResponse, PlixClient } from '../api/types'
import { PlixHttpError } from '../api/types'
import { FakePlayer } from './FakePlayer'
import { plixClientGreekFreeTvNotImplemented } from '../api/plixClientTestExtras'
import { PlaybackUnavailableError, startLocalPlayback } from './createPlayback'

function fakeClient(session: PlaybackSessionResponse): {
  client: PlixClient
  requests: PlaybackSessionRequest[]
} {
  const requests: PlaybackSessionRequest[] = []
  const client: PlixClient = {
    completePairing: async () => {
      throw new Error('not implemented')
    },
    startPairing: async () => {
      throw new Error('not implemented')
    },
    listLibraries: async () => {
      throw new Error('not implemented')
    },
    listMovies: async () => {
      throw new Error('not implemented')
    },
    getMovie: async () => {
      throw new Error('not implemented')
    },
    listMovieVersions: async () => {
      throw new Error('not implemented')
    },
    listEpisodeVersions: async () => {
      throw new Error('not implemented')
    },
    getMovieWatchProviders: async () => {
      throw new Error('not implemented')
    },
    listShows: async () => {
      throw new Error('not implemented')
    },
    getShow: async () => {
      throw new Error('not implemented')
    },
    getShowWatchProviders: async () => {
      throw new Error('not implemented')
    },
    listShowEpisodes: async () => {
      throw new Error('not implemented')
    },
    listMemories: async () => [],
    listTracks: async () => {
      throw new Error('not implemented')
    },
    createPlaybackSession: async (body) => {
      requests.push(body)
      return session
    },
    listDevices: async () => [],
    patchDeviceParentalLimit: async () => undefined,
    getContinueWatching: async () => [],
    deleteDevice: async () => undefined,
    getServerInfo: async () => {
      throw new Error('not implemented')
    },
    probeServerHealth: async () => ({ online: true, latencyMs: 1 }),
    sendPlaybackCommand: async () => {
      throw new Error('not implemented')
    },
    deletePlaybackSession: async () => {
      throw new Error('not implemented')
    },
    putProgress: async () => {
      throw new Error('not implemented')
    },
    getProgress: async () => {
      throw new Error('not implemented')
    },
    getSessionPosition: async () => {
      throw new Error('not implemented')
    },
    ...plixClientGreekFreeTvNotImplemented,
  }
  return { client, requests }
}

const BASE_URL = 'http://10.0.0.8:32400'

test('direct_play prefixes baseUrl for relative stream url', async () => {
  const { client } = fakeClient({
    mode: 'direct_play',
    url: '/stream/abc',
    reason: null,
  })
  const player = new FakePlayer()

  await startLocalPlayback(client, player, 'media1', 'movie', BASE_URL)

  expect(player.lastUrl).toBe('http://10.0.0.8:32400/stream/abc')
})

test('unavailable does not call load and throws PlaybackUnavailableError', async () => {
  const { client } = fakeClient({
    mode: 'unavailable',
    url: null,
    reason: 'file_not_found',
  })
  const player = new FakePlayer()

  let caught: unknown
  try {
    await startLocalPlayback(client, player, 'media1', 'movie', BASE_URL)
  } catch (error) {
    caught = error
  }

  expect(caught).toBeInstanceOf(PlaybackUnavailableError)
  expect((caught as PlaybackUnavailableError).reason).toBe('file_not_found')
  expect(player.loadCalled).toBe(false)
  expect(player.lastUrl).toBeNull()
})

test('transcode loads the absolute HLS url', async () => {
  const { client } = fakeClient({
    mode: 'transcode',
    url: '/transcode/s1/master.m3u8',
    reason: null,
  })
  const player = new FakePlayer()

  await startLocalPlayback(client, player, 'media1', 'episode', BASE_URL)

  expect(player.lastUrl).toBe('http://10.0.0.8:32400/transcode/s1/master.m3u8')
})

test('remux loads the absolute HLS url', async () => {
  const { client } = fakeClient({
    mode: 'remux',
    url: '/transcode/s1/master.m3u8',
    reason: null,
  })
  const player = new FakePlayer()

  await startLocalPlayback(client, player, 'media1', 'episode', BASE_URL)

  expect(player.lastUrl).toBe('http://10.0.0.8:32400/transcode/s1/master.m3u8')
})

test('transcode without a url throws missing_url', async () => {
  const { client } = fakeClient({
    mode: 'transcode',
    url: null,
    reason: null,
  })
  const player = new FakePlayer()

  let caught: unknown
  try {
    await startLocalPlayback(client, player, 'media1', 'episode', BASE_URL)
  } catch (error) {
    caught = error
  }

  expect(caught).toBeInstanceOf(PlaybackUnavailableError)
  expect((caught as PlaybackUnavailableError).reason).toBe('missing_url')
  expect(player.loadCalled).toBe(false)
})

test('local playback posts the h264 aac mp4 client profile', async () => {
  const { client, requests } = fakeClient({
    mode: 'direct_play',
    url: '/stream/abc',
    reason: null,
  })
  const player = new FakePlayer()

  await startLocalPlayback(client, player, 'media1', 'movie', BASE_URL)

  expect(requests).toEqual([
    {
      mediaId: 'media1',
      mediaKind: 'movie',
      clientCapabilities: {
        video: ['h264'],
        audio: ['aac'],
        containers: ['mp4'],
      },
    },
  ])
})

test('resume seeks after load when resumePositionMs is provided', async () => {
  const { client } = fakeClient({
    mode: 'direct_play',
    url: '/stream/abc',
    reason: null,
    sessionId: 'sess-1',
  })
  const player = new FakePlayer()
  player.durationMs = 120_000

  const result = await startLocalPlayback(client, player, 'media1', 'movie', BASE_URL, {
    resumePositionMs: 45_000,
  })

  expect(player.positionMs).toBe(45_000)
  expect(result.sessionId).toBe('sess-1')
})

test('local episode playback posts mediaKind episode', async () => {
  const { client, requests } = fakeClient({
    mode: 'direct_play',
    url: '/stream/ep',
    reason: null,
  })
  const player = new FakePlayer()

  await startLocalPlayback(client, player, 'ep-bear-s2e4', 'episode', BASE_URL)

  expect(requests).toHaveLength(1)
  expect(requests[0]?.mediaId).toBe('ep-bear-s2e4')
  expect(requests[0]?.mediaKind).toBe('episode')
})

test('playback session HTTP 404 maps to parental block reason', async () => {
  const client: PlixClient = {
    ...fakeClient({
      mode: 'direct_play',
      url: '/stream/abc',
      reason: null,
    }).client,
    createPlaybackSession: async () => {
      throw new PlixHttpError(404)
    },
  }
  const player = new FakePlayer()

  let caught: unknown
  try {
    await startLocalPlayback(client, player, 'media1', 'movie', BASE_URL)
  } catch (error) {
    caught = error
  }

  expect(caught).toBeInstanceOf(PlaybackUnavailableError)
  expect((caught as PlaybackUnavailableError).reason).toBe('device_parental_blocked')
})

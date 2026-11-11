import { expect, test } from 'vitest'
import type { PlaybackSessionResponse, PlixClient } from '../api/types'
import { FakePlayer } from './FakePlayer'
import { PlaybackUnavailableError, startLocalPlayback } from './createPlayback'

function fakeClient(session: PlaybackSessionResponse): PlixClient {
  return {
    completePairing: async () => {
      throw new Error('not implemented')
    },
    listMovies: async () => {
      throw new Error('not implemented')
    },
    createPlaybackSession: async () => session,
    listDevices: async () => [],
    sendPlaybackCommand: async () => {
      throw new Error('not implemented')
    },
    putProgress: async () => {
      throw new Error('not implemented')
    },
    getProgress: async () => {
      throw new Error('not implemented')
    },
  }
}

const BASE_URL = 'http://10.0.0.8:32400'

test('direct_play prefixes baseUrl for relative stream url', async () => {
  const client = fakeClient({
    mode: 'direct_play',
    url: '/stream/abc',
    reason: null,
  })
  const player = new FakePlayer()

  await startLocalPlayback(client, player, 'media1', 'movie', BASE_URL)

  expect(player.lastUrl).toBe('http://10.0.0.8:32400/stream/abc')
})

test('unavailable does not call load and throws PlaybackUnavailableError', async () => {
  const client = fakeClient({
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

test('transcode does not call load and throws PlaybackUnavailableError', async () => {
  const client = fakeClient({
    mode: 'transcode',
    url: '/stream/abc',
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
  expect((caught as PlaybackUnavailableError).reason).toBe('transcode')
  expect(player.loadCalled).toBe(false)
})

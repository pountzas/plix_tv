import { expect, test } from 'vitest'
import type { PlixClient } from '../api/types'
import { FakePlayer } from './FakePlayer'
import { plixClientGreekFreeTvNotImplemented } from '../api/plixClientTestExtras'
import { wireProgressOnPause } from './progressOnPause'

function fakeClient(): PlixClient & {
  putProgressCalls: [string, number][]
} {
  const putProgressCalls: [string, number][] = []
  return {
    putProgressCalls,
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
    createPlaybackSession: async () => {
      throw new Error('not implemented')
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
    putProgress: async (mediaId, positionMs) => {
      putProgressCalls.push([mediaId, positionMs])
    },
    getProgress: async () => {
      throw new Error('not implemented')
    },
    getSessionPosition: async () => {
      throw new Error('not implemented')
    },
    ...plixClientGreekFreeTvNotImplemented,
  }
}

test('onPause calls putProgress with mediaId and positionMs', async () => {
  const client = fakeClient()
  const player = new FakePlayer()
  player.positionMs = 1500

  const onPause = wireProgressOnPause({
    client,
    player,
    mediaId: 'abc',
  })
  await onPause()

  expect(client.putProgressCalls).toEqual([['abc', 1500]])
})

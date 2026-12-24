import { expect, test } from 'vitest'
import type { PlaybackSessionRequest, PlaybackSessionResponse, PlixClient } from '../api/types'
import { FakePlayer } from './FakePlayer'
import { plixClientGreekFreeTvNotImplemented } from '../api/plixClientTestExtras'
import { startLocalPlayback } from './createPlayback'
import { resolveResumePositionMs } from './resumePlayback'

function fakeClient(session: PlaybackSessionResponse): PlixClient {
  const requests: PlaybackSessionRequest[] = []
  return {
    completePairing: async () => {
      throw new Error('not implemented')
    },
    startPairing: async () => {
      throw new Error('not implemented')
    },
    listLibraries: async () => [],
    listMovies: async () => [],
    getMovie: async () => {
      throw new Error('not implemented')
    },
    listMovieVersions: async () => [],
    listEpisodeVersions: async () => [],
    getMovieWatchProviders: async () => ({ region: 'GR', providers: [] }),
    listShows: async () => [],
    getShow: async () => {
      throw new Error('not implemented')
    },
    getShowWatchProviders: async () => ({ region: 'GR', providers: [] }),
    listShowEpisodes: async () => [],
    listMemories: async () => [],
    listTracks: async () => [],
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
    sendPlaybackCommand: async () => {},
    deletePlaybackSession: async () => {},
    putProgress: async () => {},
    getProgress: async () => 33_000,
    getSessionPosition: async () => null,
    ...plixClientGreekFreeTvNotImplemented,
  }
}

test('opening partly watched media resumes at saved progress', async () => {
  const client = fakeClient({
    mode: 'direct_play',
    url: '/stream/abc',
    reason: null,
  })
  const player = new FakePlayer()
  player.durationMs = 120_000
  const resumePositionMs = await resolveResumePositionMs('movie-1', undefined, (id) =>
    client.getProgress(id),
  )
  await startLocalPlayback(client, player, 'movie-1', 'movie', 'http://lan', {
    resumePositionMs,
  })
  expect(player.positionMs).toBe(33_000)
})
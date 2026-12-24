import { expect, test } from 'vitest'
import type { DeviceDto, PlaybackCommand, PlixClient } from '../api/types'
import { castFromPlayerPosition } from './castFromPlayer'

const livingRoom: DeviceDto = { id: 'tv-1', name: 'Living room', kind: 'tv' }

function fakeCastClient(): {
  client: Pick<
    PlixClient,
    | 'createPlaybackSession'
    | 'sendPlaybackCommand'
    | 'deletePlaybackSession'
    | 'listDevices'
    | 'putProgress'
  >
  steps: string[]
} {
  const steps: string[] = []
  const client = {
    listDevices: async () => [livingRoom],
    createPlaybackSession: async () => {
      steps.push('create')
      return {
        mode: 'direct_play' as const,
        url: '/stream/m1',
        reason: null,
        sessionId: 'tv-sess',
      }
    },
    sendPlaybackCommand: async (_sessionId: string, command: PlaybackCommand) => {
      if (command.type === 'Seek') {
        steps.push(`seek:${command.positionMs}`)
      }
    },
    deletePlaybackSession: async (sessionId: string) => {
      steps.push(`delete:${sessionId}`)
    },
    putProgress: async (_mediaId: string, positionMs: number) => {
      steps.push(`progress:${positionMs}`)
    },
  }
  return { client, steps }
}

test('castFromPlayerPosition saves progress, stops local session, and seeks the TV', async () => {
  const { client, steps } = fakeCastClient()
  let paused = false
  const result = await castFromPlayerPosition({
    client,
    mediaId: 'movie-1',
    mediaKind: 'movie',
    positionMs: 55_000,
    localSessionId: 'local-sess',
    pausePlayer: () => {
      paused = true
    },
  })
  expect(paused).toBe(true)
  expect(steps).toEqual([
    'progress:55000',
    'create',
    'seek:55000',
    'delete:local-sess',
  ])
  expect(result).toEqual({ tvName: 'Living room', sessionId: 'tv-sess' })
})

test('castFromPlayerPosition saves progress under progressMediaId when provided', async () => {
  let progressMediaId = ''
  const { client } = fakeCastClient()
  const trackingClient = {
    ...client,
    putProgress: async (mediaId: string, positionMs: number) => {
      progressMediaId = mediaId
      await client.putProgress(mediaId, positionMs)
    },
  }
  await castFromPlayerPosition({
    client: trackingClient,
    mediaId: 'file-1080',
    progressMediaId: 'm-heat',
    mediaKind: 'movie',
    positionMs: 1000,
    localSessionId: null,
  })
  expect(progressMediaId).toBe('m-heat')
})

test('castFromPlayerPosition keeps the local session when startCast fails', async () => {
  const steps: string[] = []
  const client = {
    listDevices: async () => [livingRoom],
    createPlaybackSession: async () => {
      steps.push('create')
      throw new Error('server down')
    },
    sendPlaybackCommand: async () => {},
    deletePlaybackSession: async (sessionId: string) => {
      steps.push(`delete:${sessionId}`)
    },
    putProgress: async (_mediaId: string, positionMs: number) => {
      steps.push(`progress:${positionMs}`)
    },
  }
  await expect(
    castFromPlayerPosition({
      client,
      mediaId: 'movie-1',
      mediaKind: 'movie',
      positionMs: 12_000,
      localSessionId: 'local-sess',
    }),
  ).rejects.toThrow('server down')
  expect(steps).toEqual(['progress:12000', 'create'])
})
import { expect, test } from 'vitest'
import type { PlaybackCommand } from '../api/types'
import { performNowPlayingAction, type NowPlayingClient } from './nowPlayingCommands'

function recordingClient(position: number | null | (() => Promise<number | null>)): {
  client: NowPlayingClient
  commands: PlaybackCommand[]
} {
  const commands: PlaybackCommand[] = []
  const read = typeof position === 'function' ? position : async () => position
  return {
    commands,
    client: {
      sendPlaybackCommand: async (_sessionId, command) => {
        commands.push(command)
      },
      getSessionPosition: read,
    },
  }
}

test('pause sends Pause and stays on Now Playing', async () => {
  const { client, commands } = recordingClient(0)
  const result = await performNowPlayingAction({
    action: 'pause',
    client,
    sessionId: 'sess-1',
  })
  expect(commands).toEqual([{ type: 'Pause' }])
  expect(result.leave).toBe(false)
})

test('resume sends Resume and stays on Now Playing', async () => {
  const { client, commands } = recordingClient(0)
  const result = await performNowPlayingAction({
    action: 'resume',
    client,
    sessionId: 'sess-1',
  })
  expect(commands).toEqual([{ type: 'Resume' }])
  expect(result.leave).toBe(false)
})

test('stop sends Stop and leaves Now Playing', async () => {
  const { client, commands } = recordingClient(0)
  const result = await performNowPlayingAction({
    action: 'stop',
    client,
    sessionId: 'sess-1',
  })
  expect(commands).toEqual([{ type: 'Stop' }])
  expect(result.leave).toBe(true)
})

test('stop does not leave when the command fails', async () => {
  const client: NowPlayingClient = {
    sendPlaybackCommand: async () => {
      throw new Error('offline')
    },
    getSessionPosition: async () => 0,
  }
  await expect(
    performNowPlayingAction({ action: 'stop', client, sessionId: 'sess-1' }),
  ).rejects.toThrow('offline')
})

test('seek adds 15 seconds to the TV position', async () => {
  const { client, commands } = recordingClient(40_000)
  const result = await performNowPlayingAction({
    action: 'seek',
    client,
    sessionId: 'sess-1',
  })
  expect(commands).toEqual([{ type: 'Seek', positionMs: 55_000 }])
  expect(result.leave).toBe(false)
})

test('seek rejects when the TV has not reported a position', async () => {
  const { client, commands } = recordingClient(null)
  await expect(
    performNowPlayingAction({
      action: 'seek',
      client,
      sessionId: 'sess-1',
    }),
  ).rejects.toThrow(
    'The TV has not reported its position yet. Try again in a few seconds.',
  )
  expect(commands).toEqual([])
})

test('a second seek within the report window adds another 15 seconds', async () => {
  const { client, commands } = recordingClient(1_000)
  const first = await performNowPlayingAction({
    action: 'seek',
    client,
    sessionId: 'sess-1',
    nowMs: 0,
  })
  await performNowPlayingAction({
    action: 'seek',
    client,
    sessionId: 'sess-1',
    nowMs: 1_000,
    lastSeek: first.seek,
  })
  expect(commands).toEqual([
    { type: 'Seek', positionMs: 16_000 },
    { type: 'Seek', positionMs: 31_000 },
  ])
})

test('a stale last seek loses to a fresh TV report', async () => {
  const { client, commands } = recordingClient(20_000)
  await performNowPlayingAction({
    action: 'seek',
    client,
    sessionId: 'sess-1',
    nowMs: 7_000,
    lastSeek: { positionMs: 16_000, atMs: 0 },
  })
  expect(commands).toEqual([{ type: 'Seek', positionMs: 35_000 }])
})

test('seek does not send a command when the position read fails', async () => {
  const commands: PlaybackCommand[] = []
  const client: NowPlayingClient = {
    sendPlaybackCommand: async (_sessionId, command) => {
      commands.push(command)
    },
    getSessionPosition: async () => {
      throw new Error('position failed')
    },
  }
  await expect(
    performNowPlayingAction({ action: 'seek', client, sessionId: 'sess-1' }),
  ).rejects.toThrow('position failed')
  expect(commands).toEqual([])
})

import { expect, test } from 'vitest'
import type { DeviceDto, PlaybackSessionRequest } from '../api/types'
import type { KeyValueStore } from '../pairing/pairingStore'
import { loadSelectedTv, saveSelectedTv } from '../pairing/pairingStore'
import { prepareCast, startCast } from './startCast'

const livingRoom: DeviceDto = { id: 'tv-1', name: 'Living room', kind: 'tv' }
const bedroom: DeviceDto = { id: 'tv-2', name: 'Bedroom', kind: 'tv' }

function memoryStore(): KeyValueStore {
  const map = new Map<string, string>()
  return {
    getItem: async (key) => map.get(key) ?? null,
    setItem: async (key, value) => {
      map.set(key, value)
    },
  }
}

test('a saved TV is the next cast target', async () => {
  const store = memoryStore()
  await saveSelectedTv('tv-2', store)
  const selectedId = await loadSelectedTv(store)

  let body: PlaybackSessionRequest | undefined
  const started = await startCast(
    {
      listDevices: async () => [
        { id: 'tv-1', name: 'Living room', kind: 'tv' },
        { id: 'tv-2', name: 'Bedroom', kind: 'tv' },
      ],
      createPlaybackSession: async (input) => {
        body = input
        return {
          mode: 'direct_play',
          url: 'http://tv/play',
          reason: null,
          sessionId: 'sess-9',
        }
      },
    },
    'movie-1',
    'movie',
    selectedId,
  )

  expect(selectedId).toBe('tv-2')
  expect(body?.targetDeviceId).toBe('tv-2')
  expect(started).toEqual({ tvName: 'Bedroom', sessionId: 'sess-9' })
})

test('the only paired TV is the cast target without a saved id', async () => {
  let body: PlaybackSessionRequest | undefined
  const started = await startCast(
    {
      listDevices: async () => [{ id: 'tv-1', name: 'Living room', kind: 'tv' }],
      createPlaybackSession: async (input) => {
        body = input
        return {
          mode: 'direct_play',
          url: 'http://tv/play',
          reason: null,
          sessionId: 'sess-1',
        }
      },
    },
    'movie-1',
    'movie',
    null,
  )
  expect(body?.targetDeviceId).toBe('tv-1')
  expect(started).toEqual({ tvName: 'Living room', sessionId: 'sess-1' })
})

test('several TVs and no selection does not start a session', async () => {
  let called = false
  await expect(
    startCast(
      {
        listDevices: async () => [
          { id: 'tv-1', name: 'Living room', kind: 'tv' },
          { id: 'tv-2', name: 'Bedroom', kind: 'tv' },
        ],
        createPlaybackSession: async () => {
          called = true
          return {
            mode: 'direct_play',
            url: null,
            reason: null,
            sessionId: 'sess-x',
          }
        },
      },
      'movie-1',
      'movie',
      null,
    ),
  ).rejects.toThrow('No paired TV')
  expect(called).toBe(false)
})

test('prepareCast asks which TV when several are paired and none is selected', async () => {
  let called = false
  const result = await prepareCast({
    client: {
      listDevices: async () => [
        { id: 'phone-1', name: 'Pixel', kind: 'phone' },
        livingRoom,
        bedroom,
      ],
      createPlaybackSession: async () => {
        called = true
        return {
          mode: 'direct_play',
          url: null,
          reason: null,
          sessionId: 'sess-x',
        }
      },
    },
    mediaId: 'movie-1',
    mediaKind: 'movie',
    selectedId: null,
  })
  expect(result).toEqual({ type: 'choose', tvs: [livingRoom, bedroom] })
  expect(called).toBe(false)
})

test('prepareCast starts on the saved TV', async () => {
  const store = memoryStore()
  await saveSelectedTv('tv-2', store)
  let target: string | undefined
  const result = await prepareCast({
    client: {
      listDevices: async () => [livingRoom, bedroom],
      createPlaybackSession: async (input) => {
        target = input.targetDeviceId
        return {
          mode: 'direct_play',
          url: 'http://tv/play',
          reason: null,
          sessionId: 'sess-9',
        }
      },
    },
    mediaId: 'movie-1',
    mediaKind: 'movie',
    selectedId: await loadSelectedTv(store),
  })
  expect(target).toBe('tv-2')
  expect(result).toEqual({
    type: 'started',
    tvName: 'Bedroom',
    sessionId: 'sess-9',
    tvs: [livingRoom, bedroom],
  })
})

test('prepareCast starts on the only paired TV without a saved id', async () => {
  let target: string | undefined
  const result = await prepareCast({
    client: {
      listDevices: async () => [
        { id: 'phone-1', name: 'Pixel', kind: 'phone' },
        livingRoom,
      ],
      createPlaybackSession: async (input) => {
        target = input.targetDeviceId
        return {
          mode: 'direct_play',
          url: 'http://tv/play',
          reason: null,
          sessionId: 'sess-1',
        }
      },
    },
    mediaId: 'movie-1',
    mediaKind: 'movie',
    selectedId: null,
  })
  expect(target).toBe('tv-1')
  expect(result).toEqual({
    type: 'started',
    tvName: 'Living room',
    sessionId: 'sess-1',
    tvs: [livingRoom],
  })
})

test('prepareCast reports no paired TV', async () => {
  const result = await prepareCast({
    client: {
      listDevices: async () => [{ id: 'phone-1', name: 'Pixel', kind: 'phone' }],
      createPlaybackSession: async () => {
        throw new Error('should not cast')
      },
    },
    mediaId: 'movie-1',
    mediaKind: 'movie',
    selectedId: null,
  })
  expect(result).toEqual({ type: 'none' })
})

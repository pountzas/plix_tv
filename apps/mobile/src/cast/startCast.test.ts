import { expect, test } from 'vitest'
import type { DeviceDto, PlaybackSessionRequest } from '../api/types'
import type { KeyValueStore } from '../pairing/pairingStore'
import { loadSelectedTv, saveSelectedTv } from '../pairing/pairingStore'
import { prepareCast, startCast, switchCast } from './startCast'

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

test('startCast rejects an explicit TV that is no longer paired', async () => {
  let called = false
  await expect(
    startCast(
      {
        listDevices: async () => [livingRoom],
        createPlaybackSession: async () => {
          called = true
          return {
            mode: 'direct_play',
            url: null,
            reason: null,
            sessionId: 'sess-1',
          }
        },
      },
      'movie-1',
      'movie',
      'tv-gone',
    ),
  ).rejects.toThrow('That TV is no longer paired')
  expect(called).toBe(false)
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
  let listed = 0
  const result = await prepareCast({
    client: {
      listDevices: async () => {
        listed += 1
        return [livingRoom, bedroom]
      },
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
  expect(listed).toBe(1)
  expect(result).toEqual({
    type: 'started',
    tvId: 'tv-2',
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
    tvId: 'tv-1',
    tvName: 'Living room',
    sessionId: 'sess-1',
    tvs: [livingRoom],
  })
})

test('switchCast starts the new session, saves that TV, then deletes the old session', async () => {
  const store = memoryStore()
  await saveSelectedTv('tv-1', store)
  const steps: string[] = []
  const result = await switchCast({
    client: {
      listDevices: async () => [livingRoom, bedroom],
      createPlaybackSession: async (input) => {
        steps.push(`create:${input.targetDeviceId}`)
        return {
          mode: 'direct_play',
          url: 'http://tv/play',
          reason: null,
          sessionId: 'sess-2',
        }
      },
      deletePlaybackSession: async (sessionId) => {
        steps.push(`delete:${sessionId}`)
      },
    },
    store: {
      getItem: (key) => store.getItem(key),
      setItem: async (key, value) => {
        steps.push(`save:${value}`)
        await store.setItem(key, value)
      },
    },
    mediaId: 'movie-1',
    mediaKind: 'movie',
    tvId: 'tv-2',
    current: { tvId: 'tv-1', sessionId: 'sess-1' },
  })
  expect(steps).toEqual(['create:tv-2', 'save:tv-2', 'delete:sess-1'])
  expect(await loadSelectedTv(store)).toBe('tv-2')
  expect(result).toEqual({ tvId: 'tv-2', tvName: 'Bedroom', sessionId: 'sess-2' })
})

test('a failed switch keeps the old session and the saved TV', async () => {
  const store = memoryStore()
  await saveSelectedTv('tv-1', store)
  let deleted = false
  await expect(
    switchCast({
      client: {
        listDevices: async () => [livingRoom, bedroom],
        createPlaybackSession: async () => {
          throw new Error('server down')
        },
        deletePlaybackSession: async () => {
          deleted = true
        },
      },
      store,
      mediaId: 'movie-1',
      mediaKind: 'movie',
      tvId: 'tv-2',
      current: { tvId: 'tv-1', sessionId: 'sess-1' },
    }),
  ).rejects.toThrow('server down')
  expect(deleted).toBe(false)
  expect(await loadSelectedTv(store)).toBe('tv-1')
})

test('switchCast does nothing when the picked TV is already playing', async () => {
  const store = memoryStore()
  await saveSelectedTv('tv-1', store)
  let created = false
  let deleted = false
  const result = await switchCast({
    client: {
      listDevices: async () => [livingRoom, bedroom],
      createPlaybackSession: async () => {
        created = true
        throw new Error('should not create')
      },
      deletePlaybackSession: async () => {
        deleted = true
      },
    },
    store,
    mediaId: 'movie-1',
    mediaKind: 'movie',
    tvId: 'tv-1',
    current: { tvId: 'tv-1', sessionId: 'sess-1' },
  })
  expect(result).toBe('unchanged')
  expect(created).toBe(false)
  expect(deleted).toBe(false)
  expect(await loadSelectedTv(store)).toBe('tv-1')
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

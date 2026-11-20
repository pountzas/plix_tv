import { beforeEach, expect, test } from 'vitest'
import { PAIRING_KEY, type KeyValueStore } from '../pairing/pairingStore'
import type { PlixClient } from '../api/types'
import {
  UnpairServerError,
  forgetPhoneLocally,
  unpairPhone,
} from './settingsUnpair'

const pairingJson = JSON.stringify({
  baseUrl: 'https://10.0.0.8:32400',
  certSha256: 'a'.repeat(64),
  token: 'secret-token-value',
  deviceId: 'phone-self',
})

function memoryStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>([[PAIRING_KEY, pairingJson]])
  return {
    data,
    getItem: async (key) => data.get(key) ?? null,
    setItem: async (key, value) => {
      data.set(key, value)
    },
    deleteItem: async (key) => {
      data.delete(key)
    },
  }
}

let store = memoryStore()
let deleteCalls: string[] = []

function client(overrides?: Partial<PlixClient>): PlixClient {
  return {
    completePairing: async () => {
      throw new Error('unexpected')
    },
    listMovies: async () => [],
    listShows: async () => [],
    listShowEpisodes: async () => [],
    listTracks: async () => [],
    createPlaybackSession: async () => {
      throw new Error('unexpected')
    },
    listDevices: async () => [],
    getServerInfo: async () => ({
      name: 'NIKOS-PC',
      version: '0.1.0',
      apiVersion: '0.3.0',
    }),
    probeServerHealth: async () => ({ online: true, latencyMs: 1 }),
    sendPlaybackCommand: async () => undefined,
    deletePlaybackSession: async () => undefined,
    putProgress: async () => undefined,
    getProgress: async () => null,
    getSessionPosition: async () => null,
    deleteDevice: async (id) => {
      deleteCalls.push(id)
    },
    ...overrides,
  }
}

beforeEach(() => {
  store = memoryStore()
  deleteCalls = []
})

test('unpairPhone deletes device on server then clears pairing store', async () => {
  await unpairPhone(client(), 'phone-self', store)
  expect(deleteCalls).toEqual(['phone-self'])
  expect(store.data.has(PAIRING_KEY)).toBe(false)
})

test('unpairPhone clears token when server returns 401', async () => {
  await unpairPhone(
    client({
      deleteDevice: async () => {
        throw new Error('deleteDevice failed: 401')
      },
    }),
    'phone-self',
    store,
  )
  expect(store.data.has(PAIRING_KEY)).toBe(false)
})

test('unpairPhone clears token when server returns 404', async () => {
  await unpairPhone(
    client({
      deleteDevice: async () => {
        throw new Error('deleteDevice failed: 404')
      },
    }),
    'phone-self',
    store,
  )
  expect(store.data.has(PAIRING_KEY)).toBe(false)
})

test('unpairPhone throws UnpairServerError on other HTTP failures', async () => {
  await expect(
    unpairPhone(
      client({
        deleteDevice: async () => {
          throw new Error('deleteDevice failed: 500')
        },
      }),
      'phone-self',
      store,
    ),
  ).rejects.toBeInstanceOf(UnpairServerError)
  expect(store.data.get(PAIRING_KEY)).toBe(pairingJson)
})

test('forgetPhoneLocally clears pairing without calling server', async () => {
  await forgetPhoneLocally(store)
  expect(deleteCalls).toEqual([])
  expect(store.data.has(PAIRING_KEY)).toBe(false)
})
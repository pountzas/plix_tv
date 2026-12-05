import { expect, test } from 'vitest'
import { PlixHttpError } from '../api/types'
import type { KeyValueStore } from './pairingStore'
import {
  forgetLocalPairing,
  loadPairing,
  savePairing,
  UnpairServerError,
  unpairFromServer,
} from './pairingStore'

function createMemoryStore(): KeyValueStore {
  const map = new Map<string, string>()
  return {
    getItem: async (key) => map.get(key) ?? null,
    setItem: async (key, value) => {
      map.set(key, value)
    },
    deleteItem: async (key) => {
      map.delete(key)
    },
  }
}

test('loadPairing rejects legacy pairing without certSha256', async () => {
  const store = createMemoryStore()
  await store.setItem(
    'plix.pairing',
    JSON.stringify({
      baseUrl: 'http://192.168.1.5:32400',
      token: 't',
      deviceId: 'd',
    }),
  )
  expect(await loadPairing(store)).toBeNull()
})

test('savePairing then loadPairing returns saved state', async () => {
  const store = createMemoryStore()
  const state = {
    baseUrl: 'https://10.0.0.8:32400',
    certSha256: 'a'.repeat(64),
    token: 't',
    deviceId: 'd',
  }
  await savePairing(state, store)
  expect(await loadPairing(store)).toEqual(state)
})

test('forgetLocalPairing clears stored pairing', async () => {
  const store = createMemoryStore()
  const state = {
    baseUrl: 'https://10.0.0.8:32400',
    certSha256: 'a'.repeat(64),
    token: 't',
    deviceId: 'd',
  }
  await savePairing(state, store)
  await forgetLocalPairing(store)
  expect(await loadPairing(store)).toBeNull()
})

test('unpairFromServer deletes device then clears store on success', async () => {
  const store = createMemoryStore()
  const state = {
    baseUrl: 'https://10.0.0.8:32400',
    certSha256: 'a'.repeat(64),
    token: 't',
    deviceId: 'phone-self',
  }
  await savePairing(state, store)
  let deletedId: string | undefined
  await unpairFromServer({
    deviceId: state.deviceId,
    deleteDevice: async (id) => {
      deletedId = id
    },
    store,
  })
  expect(deletedId).toBe('phone-self')
  expect(await loadPairing(store)).toBeNull()
})

test('unpairFromServer clears store when delete returns 401', async () => {
  const store = createMemoryStore()
  const state = {
    baseUrl: 'https://10.0.0.8:32400',
    certSha256: 'a'.repeat(64),
    token: 't',
    deviceId: 'd',
  }
  await savePairing(state, store)
  await unpairFromServer({
    deviceId: state.deviceId,
    deleteDevice: async () => {
      throw new PlixHttpError(401)
    },
    store,
  })
  expect(await loadPairing(store)).toBeNull()
})

test('unpairFromServer clears store when delete returns 404', async () => {
  const store = createMemoryStore()
  const state = {
    baseUrl: 'https://10.0.0.8:32400',
    certSha256: 'a'.repeat(64),
    token: 't',
    deviceId: 'd',
  }
  await savePairing(state, store)
  await unpairFromServer({
    deviceId: state.deviceId,
    deleteDevice: async () => {
      throw new PlixHttpError(404)
    },
    store,
  })
  expect(await loadPairing(store)).toBeNull()
})

test('UnpairServerError preserves HTTP status from PlixHttpError', () => {
  const err = new UnpairServerError(new PlixHttpError(403))
  expect(err.httpStatus).toBe(403)
})

test('unpairFromServer throws UnpairServerError on 500 and keeps pairing', async () => {
  const store = createMemoryStore()
  const state = {
    baseUrl: 'https://10.0.0.8:32400',
    certSha256: 'a'.repeat(64),
    token: 't',
    deviceId: 'd',
  }
  await savePairing(state, store)
  await expect(
    unpairFromServer({
      deviceId: state.deviceId,
      deleteDevice: async () => {
        throw new PlixHttpError(500)
      },
      store,
    }),
  ).rejects.toBeInstanceOf(UnpairServerError)
  expect(await loadPairing(store)).toEqual(state)
})

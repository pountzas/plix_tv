import { expect, test } from 'vitest'
import type { KeyValueStore } from './pairingStore'
import { loadPairing, savePairing } from './pairingStore'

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

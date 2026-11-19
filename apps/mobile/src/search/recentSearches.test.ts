import { expect, test } from 'vitest'
import type { KeyValueStore } from '../pairing/pairingStore'
import {
  clearRecentSearches,
  loadRecentSearches,
  pushRecentSearch,
  RECENT_SEARCHES_KEY,
} from './recentSearches'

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

test('pushRecentSearch stores trimmed queries newest-first with max 10', async () => {
  const store = createMemoryStore()
  await pushRecentSearch('  heat ', store)
  await pushRecentSearch('bear', store)
  await pushRecentSearch('heat', store)
  expect(await loadRecentSearches(store)).toEqual(['heat', 'bear'])
  const raw = await store.getItem(RECENT_SEARCHES_KEY)
  expect(raw).toBe(JSON.stringify(['heat', 'bear']))
})

test('pushRecentSearch ignores blank queries', async () => {
  const store = createMemoryStore()
  await pushRecentSearch('   ', store)
  expect(await loadRecentSearches(store)).toEqual([])
})

test('clearRecentSearches removes stored queries', async () => {
  const store = createMemoryStore()
  await pushRecentSearch('dune', store)
  await clearRecentSearches(store)
  expect(await loadRecentSearches(store)).toEqual([])
})

test('loadRecentSearches returns empty when unset', async () => {
  const store = createMemoryStore()
  expect(await loadRecentSearches(store)).toEqual([])
})

test('pushRecentSearch keeps only the 10 newest', async () => {
  const store = createMemoryStore()
  for (let i = 1; i <= 12; i += 1) {
    await pushRecentSearch(`q${i}`, store)
  }
  const recent = await loadRecentSearches(store)
  expect(recent).toHaveLength(10)
  expect(recent[0]).toBe('q12')
  expect(recent).not.toContain('q1')
  expect(recent).not.toContain('q2')
})

test('loadRecentSearches returns empty for corrupt JSON', async () => {
  const store = createMemoryStore()
  await store.setItem(RECENT_SEARCHES_KEY, '{not json')
  expect(await loadRecentSearches(store)).toEqual([])
})
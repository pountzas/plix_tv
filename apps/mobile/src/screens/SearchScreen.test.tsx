/* eslint-disable @typescript-eslint/no-deprecated -- react-test-renderer smoke tests */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import * as React from 'react'
import TestRenderer from 'react-test-renderer'
import { beforeEach, expect, test, vi } from 'vitest'
import { PAIRING_KEY } from '../pairing/pairingStore'
import { RECENT_SEARCHES_KEY } from '../search/recentSearches'
import { SearchScreen } from './SearchScreen'

const getItemMock = vi.fn<(_key: string) => Promise<string | null>>()

const stableAdapter = {
  getItem: (key: string) => getItemMock(key),
  setItem: vi.fn(async () => undefined),
  deleteItem: vi.fn(async () => undefined),
}

let adapterCreates = 0

vi.mock('../pairing/secureStoreAdapter', () => ({
  createSecureStoreAdapter: () => {
    adapterCreates += 1
    return stableAdapter
  },
}))

vi.mock('../api/client', () => ({
  createClient: () => ({
    listMovies: async () => [],
    listShows: async () => [],
  }),
}))

beforeEach(() => {
  adapterCreates = 0
  getItemMock.mockReset()
  getItemMock.mockImplementation(async (key) => {
    if (key === PAIRING_KEY) {
      return JSON.stringify({
        baseUrl: 'https://10.0.0.8:32400',
        certSha256: 'a'.repeat(64),
        token: 't',
        deviceId: 'd',
      })
    }
    if (key === RECENT_SEARCHES_KEY) {
      return null
    }
    return null
  })
})

test('SearchScreen without store prop creates one secure store adapter and bounded getItem calls', async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  TestRenderer.create(
    <QueryClientProvider client={client}>
      <SearchScreen
        onNeedPair={() => undefined}
        onOpenMovie={() => undefined}
        onOpenShow={() => undefined}
      />
    </QueryClientProvider>,
  )
  await new Promise((resolve) => {
    setTimeout(resolve, 0)
  })
  expect(adapterCreates).toBe(1)
  expect(getItemMock.mock.calls.length).toBeLessThanOrEqual(6)
})
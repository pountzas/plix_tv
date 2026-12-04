/* eslint-disable @typescript-eslint/no-deprecated -- react-test-renderer smoke tests */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type * as React from 'react'
import TestRenderer from 'react-test-renderer'
import { beforeEach, expect, test, vi } from 'vitest'
import { PAIRING_KEY } from '../pairing/pairingStore'
import { PLAYBACK_PREFERENCES_KEY } from '../player/playbackPreferences'
import { SettingsScreen } from './SettingsScreen'

const getItemMock = vi.fn<(_key: string) => Promise<string | null>>()

const stableAdapter = {
  getItem: (key: string) => getItemMock(key),
  setItem: vi.fn(async () => undefined),
  deleteItem: vi.fn(async () => undefined),
}

vi.mock('../pairing/secureStoreAdapter', () => ({
  createSecureStoreAdapter: () => stableAdapter,
}))

vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
}))

vi.mock('../api/client', () => ({
  createClient: () => ({
    getServerInfo: async () => ({
      name: 'NIKOS-PC',
      version: '0.1.0',
      apiVersion: '0.1.0-slice1',
    }),
    probeServerHealth: async () => ({ online: true, latencyMs: 5 }),
    deleteDevice: async () => undefined,
  }),
}))

const SECRET_TOKEN = 'super-secret-bearer-token-xyz'

beforeEach(() => {
  getItemMock.mockReset()
  getItemMock.mockImplementation(async (key) => {
    if (key === PAIRING_KEY) {
      return JSON.stringify({
        baseUrl: 'https://10.0.0.8:32400',
        certSha256: 'a'.repeat(64),
        token: SECRET_TOKEN,
        deviceId: 'phone-1',
      })
    }
    if (key === PLAYBACK_PREFERENCES_KEY) {
      return JSON.stringify({ subtitleMode: 'off', audioLanguage: 'en' })
    }
    return null
  })
})

test('SettingsScreen never renders the bearer token value', async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const tree = TestRenderer.create(
    <QueryClientProvider client={client}>
      <SettingsScreen onNeedPair={() => undefined} store={stableAdapter} />
    </QueryClientProvider>,
  )
  for (let attempt = 0; attempt < 20; attempt += 1) {
    await new Promise((resolve) => {
      setTimeout(resolve, 0)
    })
    const json = JSON.stringify(tree.toJSON())
    if (json.includes('Token saved securely')) {
      expect(json).not.toContain(SECRET_TOKEN)
      return
    }
  }
  expect(JSON.stringify(tree.toJSON())).toContain('Token saved securely')
})

test('SettingsScreen shows Quality Original read-only', async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const tree = TestRenderer.create(
    <QueryClientProvider client={client}>
      <SettingsScreen onNeedPair={() => undefined} store={stableAdapter} />
    </QueryClientProvider>,
  )
  for (let attempt = 0; attempt < 20; attempt += 1) {
    await new Promise((resolve) => {
      setTimeout(resolve, 0)
    })
    const json = JSON.stringify(tree.toJSON())
    if (json.includes('Original')) {
      expect(json).toContain('Original')
      return
    }
  }
  const json = JSON.stringify(tree.toJSON())
  expect(json).toContain('Original')
})

test('SettingsScreen loads pairing once across three parent rerenders', async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const onNeedPair = vi.fn()
  const element = (
    <QueryClientProvider client={client}>
      <SettingsScreen onNeedPair={onNeedPair} store={stableAdapter} />
    </QueryClientProvider>
  )
  const tree = TestRenderer.create(element)
  tree.update(element)
  tree.update(element)
  for (let attempt = 0; attempt < 20; attempt += 1) {
    await new Promise((resolve) => {
      setTimeout(resolve, 0)
    })
  }
  const pairingReads = getItemMock.mock.calls.filter(([key]) => key === PAIRING_KEY)
  expect(pairingReads.length).toBe(1)
})
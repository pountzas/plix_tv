import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import * as React from 'react'
import TestRenderer from 'react-test-renderer'
import { act } from 'react'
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
  let tree: TestRenderer.ReactTestRenderer
  await act(async () => {
    tree = TestRenderer.create(
      <QueryClientProvider client={client}>
        <SettingsScreen onNeedPair={() => undefined} />
      </QueryClientProvider>,
    )
  })
  const json = JSON.stringify(tree!.toJSON())
  expect(json).not.toContain(SECRET_TOKEN)
  expect(json).toContain('Token saved securely')
})

test('SettingsScreen shows Quality Original read-only', async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  let tree: TestRenderer.ReactTestRenderer
  await act(async () => {
    tree = TestRenderer.create(
      <QueryClientProvider client={client}>
        <SettingsScreen onNeedPair={() => undefined} />
      </QueryClientProvider>,
    )
  })
  const json = JSON.stringify(tree!.toJSON())
  expect(json).toContain('Original')
})
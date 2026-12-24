/* eslint-disable @typescript-eslint/no-deprecated -- react-test-renderer smoke tests */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import TestRenderer from 'react-test-renderer'
import { describe, expect, it, vi } from 'vitest'
import type { KeyValueStore } from '../pairing/pairingStore'
import { GreekFreeTvTitleScreen } from './GreekFreeTvTitleScreen'

vi.mock('expo-clipboard', () => ({
  setStringAsync: vi.fn(),
}))

vi.mock('expo-linking', () => ({
  openURL: vi.fn(),
}))

const store: KeyValueStore = {
  getItem: async () => null,
  setItem: async () => undefined,
  deleteItem: async () => undefined,
}

vi.mock('../pairing/secureStoreAdapter', () => ({
  createSecureStoreAdapter: () => store,
}))

vi.mock('../pairing/pairingStore', () => ({
  loadPairing: vi.fn().mockResolvedValue({
    baseUrl: 'http://192.168.1.5:32400',
    token: 'tok',
    certSha256: 'abc',
  }),
}))

vi.mock('./watchOnPreferences', () => ({
  loadWatchOnPreferences: vi.fn().mockResolvedValue({ region: 'GR' }),
}))

vi.mock('../api/client', () => ({
  createClient: () => ({
    listGreekFreeTvChannels: vi.fn().mockResolvedValue([]),
    putOfficialPageProgress: vi.fn(),
  }),
}))

function wait(ms: number) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

describe('GreekFreeTvTitleScreen', () => {
  it('shows not found when the title is missing from the catalog', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    let tree: TestRenderer.ReactTestRenderer | undefined
    await TestRenderer.act(async () => {
      tree = TestRenderer.create(
        <QueryClientProvider client={queryClient}>
          <GreekFreeTvTitleScreen
            titleId="gftv:missing"
            onBack={() => {}}
            store={store}
          />
        </QueryClientProvider>,
      )
    })
    await TestRenderer.act(async () => {
      await wait(50)
    })
    const output = JSON.stringify(tree?.toJSON())
    expect(output).toContain('Title not found')
  })
})
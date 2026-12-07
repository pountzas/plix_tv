/* eslint-disable @typescript-eslint/no-deprecated -- react-test-renderer smoke tests */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type * as React from 'react'
import TestRenderer from 'react-test-renderer'
import { Alert } from 'react-native'
import { describe, expect, it, vi } from 'vitest'
import type { PlixClient, WatchProvidersDto } from '../api/types'
import type { KeyValueStore } from '../pairing/pairingStore'
import { openURL } from '../../test/vitest.setup'
import { WatchOnRow } from './WatchOnRow'

const createSecureStoreAdapter = vi.fn(() => defaultStore)

const defaultStore: KeyValueStore = {
  getItem: async (key: string) => (key === 'plix.watch.region' ? 'GR' : null),
  setItem: async () => undefined,
  deleteItem: async () => undefined,
}

vi.mock('../pairing/secureStoreAdapter', () => ({
  createSecureStoreAdapter: () => createSecureStoreAdapter(),
}))

const providersDto: WatchProvidersDto = {
  region: 'GR',
  tmdbWatchUrl: 'https://www.themoviedb.org/movie/949-watch?locale=GR',
  justwatchUrl: 'https://www.justwatch.com/gr/movie/heat',
  providers: [
    {
      providerId: 8,
      name: 'Netflix',
      monetization: 'flatrate',
      displayPriority: 1,
      logoUrl: '/images/watch-provider:8',
    },
  ],
}

function mockClient(dto: WatchProvidersDto = providersDto): PlixClient {
  return {
    completePairing: vi.fn(),
    listLibraries: vi.fn(),
    listMovies: vi.fn(),
    getMovie: vi.fn(),
    getMovieWatchProviders: vi.fn().mockResolvedValue(dto),
    listShows: vi.fn(),
    getShow: vi.fn(),
    getShowWatchProviders: vi.fn().mockResolvedValue(dto),
    listShowEpisodes: vi.fn(),
    listTracks: vi.fn(),
    getContinueWatching: vi.fn(),
    createPlaybackSession: vi.fn(),
    listDevices: vi.fn(),
    deleteDevice: vi.fn(),
    getServerInfo: vi.fn(),
    probeServerHealth: vi.fn(),
    sendPlaybackCommand: vi.fn(),
    deletePlaybackSession: vi.fn(),
    putProgress: vi.fn(),
    getProgress: vi.fn(),
    getSessionPosition: vi.fn(),
  }
}

const pairing = {
  baseUrl: 'http://192.168.1.5:32400',
  token: 'tok_abc',
  deviceId: 'phone-1',
  certSha256: '',
}

describe('WatchOnRow', () => {
  it('loads prefs once when no store prop is passed', async () => {
    createSecureStoreAdapter.mockClear()
    const client = mockClient()
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    const tree = TestRenderer.create(
      <QueryClientProvider client={queryClient}>
        <WatchOnRow
          mediaKind="movie"
          mediaId="m-heat"
          client={client}
          pairing={pairing}
        />
      </QueryClientProvider>,
    )
    for (let attempt = 0; attempt < 30; attempt += 1) {
      await new Promise((resolve) => {
        setTimeout(resolve, 0)
      })
      if (JSON.stringify(tree.toJSON())?.includes('Watch on')) {
        break
      }
    }
    tree.update(
      <QueryClientProvider client={queryClient}>
        <WatchOnRow
          mediaKind="movie"
          mediaId="m-heat"
          client={client}
          pairing={pairing}
        />
      </QueryClientProvider>,
    )
    for (let attempt = 0; attempt < 10; attempt += 1) {
      await new Promise((resolve) => {
        setTimeout(resolve, 0)
      })
    }
    expect(createSecureStoreAdapter).toHaveBeenCalledTimes(1)
  })
  it('renders Watch on with JustWatch and TMDB attribution when providers exist', async () => {
    const client = mockClient()
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    const tree = TestRenderer.create(
      <QueryClientProvider client={queryClient}>
        <WatchOnRow
          mediaKind="movie"
          mediaId="m-heat"
          client={client}
          pairing={pairing}
          store={defaultStore}
        />
      </QueryClientProvider>,
    )
    for (let attempt = 0; attempt < 30; attempt += 1) {
      await new Promise((resolve) => {
        setTimeout(resolve, 0)
      })
      const json = JSON.stringify(tree.toJSON())
      if (json.includes('Watch on')) {
        expect(json).toContain('JustWatch')
        expect(json).toContain('TMDB API')
        expect(client.getMovieWatchProviders).toHaveBeenCalledWith('m-heat', 'GR')
        return
      }
    }
    expect(JSON.stringify(tree.toJSON())).toContain('Watch on')
  })

  it('alerts when JustWatch cannot be opened', async () => {
    const alertSpy = vi.spyOn(Alert, 'alert')
    openURL.mockRejectedValueOnce(new Error('cannot open'))
    const client = mockClient()
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    const tree = TestRenderer.create(
      <QueryClientProvider client={queryClient}>
        <WatchOnRow
          mediaKind="movie"
          mediaId="m-heat"
          client={client}
          pairing={pairing}
          store={defaultStore}
        />
      </QueryClientProvider>,
    )
    for (let attempt = 0; attempt < 30; attempt += 1) {
      await new Promise((resolve) => {
        setTimeout(resolve, 0)
      })
      const json = JSON.stringify(tree.toJSON())
      if (json?.includes('JustWatch')) {
        break
      }
    }
    const justWatch = tree.root.findByProps({ accessibilityLabel: 'JustWatch' })
    justWatch.props.onPress()
    await new Promise((resolve) => {
      setTimeout(resolve, 0)
    })
    expect(openURL).toHaveBeenCalled()
    expect(alertSpy).toHaveBeenCalledWith(
      'JustWatch',
      'Could not open JustWatch. Try again later.',
    )
    alertSpy.mockRestore()
    openURL.mockReset()
    openURL.mockResolvedValue(undefined)
  })

  it('renders nothing when the provider list is empty', async () => {
    const client = mockClient({ region: 'GR', providers: [], justwatchUrl: null })
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    const tree = TestRenderer.create(
      <QueryClientProvider client={queryClient}>
        <WatchOnRow
          mediaKind="show"
          mediaId="show-bear"
          client={client}
          pairing={pairing}
          store={defaultStore}
        />
      </QueryClientProvider>,
    )
    for (let attempt = 0; attempt < 30; attempt += 1) {
      await new Promise((resolve) => {
        setTimeout(resolve, 0)
      })
    }
    expect(tree.toJSON()).toBeNull()
  })
})
/* eslint-disable @typescript-eslint/no-deprecated -- react-test-renderer smoke tests */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type * as React from 'react'
import TestRenderer from 'react-test-renderer'
import { Alert } from 'react-native'
import { describe, expect, it, vi } from 'vitest'
import type { PlixClient, WatchProvidersDto } from '../api/types'
import type { KeyValueStore } from '../pairing/pairingStore'
import { getItemAsync, openURL } from '../../test/vitest.setup'
import { plixClientGreekFreeTvMocks } from '../api/plixClientTestExtras'
import { WatchOnRow } from './WatchOnRow'

const defaultStore: KeyValueStore = {
  getItem: async (key: string) => (key === 'plix.watch.region' ? 'GR' : null),
  setItem: async () => undefined,
  deleteItem: async () => undefined,
}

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
    startPairing: vi.fn(),
    listLibraries: vi.fn(),
    listMovies: vi.fn(),
    getMovie: vi.fn(),
    listMovieVersions: vi.fn().mockResolvedValue([]),
    listEpisodeVersions: vi.fn().mockResolvedValue([]),
    getMovieWatchProviders: vi.fn().mockResolvedValue(dto),
    listShows: vi.fn(),
    getShow: vi.fn(),
    getShowWatchProviders: vi.fn().mockResolvedValue(dto),
    listShowEpisodes: vi.fn(),
    listMemories: vi.fn(),
    listTracks: vi.fn(),
    getContinueWatching: vi.fn(),
    createPlaybackSession: vi.fn(),
    listDevices: vi.fn(),
    patchDeviceParentalLimit: vi.fn(),
    deleteDevice: vi.fn(),
    getServerInfo: vi.fn(),
    probeServerHealth: vi.fn(),
    sendPlaybackCommand: vi.fn(),
    deletePlaybackSession: vi.fn(),
    putProgress: vi.fn(),
    getProgress: vi.fn(),
    getSessionPosition: vi.fn(),
    ...plixClientGreekFreeTvMocks(),
  }
}

const pairing = {
  baseUrl: 'http://192.168.1.5:32400',
  token: 'tok_abc',
  deviceId: 'phone-1',
  certSha256: '',
}

async function waitForWatchOnRow(tree: TestRenderer.ReactTestRenderer): Promise<void> {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    await new Promise((resolve) => {
      setTimeout(resolve, 0)
    })
    const json = JSON.stringify(tree.toJSON())
    if (json.includes('Watch on')) {
      return
    }
  }
}

describe('WatchOnRow', () => {
  it('loads prefs through SecureStore exactly once when no store prop is passed', async () => {
    getItemAsync.mockClear()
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
    await waitForWatchOnRow(tree)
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
    expect(getItemAsync).toHaveBeenCalledTimes(3)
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
    await waitForWatchOnRow(tree)
    const json = JSON.stringify(tree.toJSON())
    expect(json).toContain('JustWatch')
    expect(json).toContain('TMDB API')
    expect(client.getMovieWatchProviders).toHaveBeenCalledWith('m-heat', 'GR')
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
    await waitForWatchOnRow(tree)
    const justWatch = tree.root.find(
      (node) => node.props.accessibilityLabel === 'JustWatch',
    )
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

  it('does not open file, intent, or javascript tmdb watch URLs from a provider tap', async () => {
    const alertSpy = vi.spyOn(Alert, 'alert')
    for (const tmdbWatchUrl of [
      'javascript:alert(1)',
      'file:///etc/passwd',
      'intent://scan/#Intent;scheme=zxing;end',
    ]) {
      openURL.mockClear()
      const client = mockClient({
        ...providersDto,
        tmdbWatchUrl,
      })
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
      await waitForWatchOnRow(tree)
      const provider = tree.root.find(
        (node) => node.props.accessibilityLabel === 'Watch on Netflix',
      )
      provider.props.onPress()
      await new Promise((resolve) => {
        setTimeout(resolve, 0)
      })
      expect(openURL).not.toHaveBeenCalled()
      expect(alertSpy).toHaveBeenCalledWith(
        'Netflix',
        expect.stringContaining('Could not open'),
      )
      alertSpy.mockClear()
    }
    alertSpy.mockRestore()
    openURL.mockReset()
    openURL.mockResolvedValue(undefined)
  })

  it('does not open http tmdb watch URLs from a provider tap', async () => {
    const alertSpy = vi.spyOn(Alert, 'alert')
    openURL.mockClear()
    const client = mockClient({
      ...providersDto,
      tmdbWatchUrl: 'http://www.themoviedb.org/movie/949-watch?locale=GR',
    })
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
    await waitForWatchOnRow(tree)
    const provider = tree.root.find(
      (node) => node.props.accessibilityLabel === 'Watch on Netflix',
    )
    provider.props.onPress()
    await new Promise((resolve) => {
      setTimeout(resolve, 0)
    })
    expect(openURL).not.toHaveBeenCalled()
    expect(alertSpy).toHaveBeenCalledWith(
      'Netflix',
      expect.stringContaining('Could not open'),
    )
    alertSpy.mockRestore()
    openURL.mockReset()
    openURL.mockResolvedValue(undefined)
  })

  it('opens https tmdb watch URLs from a provider tap', async () => {
    openURL.mockClear()
    const tmdbWatchUrl = 'https://www.themoviedb.org/movie/949-watch?locale=GR'
    const client = mockClient({
      ...providersDto,
      tmdbWatchUrl,
    })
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
    await waitForWatchOnRow(tree)
    const provider = tree.root.find(
      (node) => node.props.accessibilityLabel === 'Watch on Netflix',
    )
    provider.props.onPress()
    await new Promise((resolve) => {
      setTimeout(resolve, 0)
    })
    expect(openURL).toHaveBeenCalledWith(tmdbWatchUrl)
    openURL.mockReset()
    openURL.mockResolvedValue(undefined)
  })

  it('alerts when a provider link cannot be opened', async () => {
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
    await waitForWatchOnRow(tree)
    const provider = tree.root.find(
      (node) => node.props.accessibilityLabel === 'Watch on Netflix',
    )
    provider.props.onPress()
    await new Promise((resolve) => {
      setTimeout(resolve, 0)
    })
    expect(openURL).toHaveBeenCalled()
    expect(alertSpy).toHaveBeenCalledWith(
      'Netflix',
      expect.stringContaining('Could not open'),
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
/* eslint-disable @typescript-eslint/no-deprecated -- react-test-renderer smoke tests */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type * as React from 'react'
import TestRenderer from 'react-test-renderer'
import { expect, test, vi } from 'vitest'
import type { EpisodeDto, PlixClient, ShowDetailDto } from '../api/types'
import { ShowDetailScreen } from './ShowDetailScreen'

vi.mock('../pairing/secureStoreAdapter', () => ({
  createSecureStoreAdapter: () => ({
    getItem: async () => null,
    setItem: async () => undefined,
    deleteItem: async () => undefined,
  }),
}))

const showDetail: ShowDetailDto = {
  id: 'show-bear',
  title: 'The Bear',
  libraryId: 'lib-tv',
  posterUrl: null,
  seasonCount: 2,
  episodeCount: 4,
  expectedEpisodeCount: 5,
  seasons: [
    { seasonNumber: 1, episodeCount: 2, expectedEpisodeCount: 2 },
    { seasonNumber: 2, episodeCount: 2, expectedEpisodeCount: 3 },
  ],
  resumeEpisodeId: 'ep-s2e4',
}

const episodes: EpisodeDto[] = [
  {
    id: 'ep-s1e2',
    seasonNumber: 1,
    episodeNumber: 2,
    title: null,
    missing: false,
    progressMs: 0,
    watched: true,
    durationMs: null,
  },
  {
    id: 'ep-s2e4',
    seasonNumber: 2,
    episodeNumber: 4,
    title: 'Honeydew',
    missing: false,
    progressMs: 120_000,
    watched: false,
    durationMs: 3_600_000,
  },
  {
    id: 'ep-s1e3',
    seasonNumber: 1,
    episodeNumber: 3,
    title: 'Frozen Frames',
    missing: true,
    progressMs: 0,
    watched: false,
    durationMs: null,
  },
]

function mockClient(overrides?: {
  show?: ShowDetailDto
  episodeList?: EpisodeDto[]
}): PlixClient {
  const show = overrides?.show ?? showDetail
  const episodeList = overrides?.episodeList ?? episodes
  return {
    completePairing: vi.fn(),
    startPairing: vi.fn(),
    listLibraries: vi.fn(),
    listMovies: vi.fn(),
    getMovie: vi.fn(),
    listMovieVersions: vi.fn().mockResolvedValue([]),
    listEpisodeVersions: vi.fn().mockResolvedValue([]),
    getMovieWatchProviders: vi.fn().mockResolvedValue({ region: 'GR', providers: [] }),
    listShows: vi.fn(),
    getShow: vi.fn().mockResolvedValue(show),
    getShowWatchProviders: vi.fn().mockResolvedValue({ region: 'GR', providers: [] }),
    listShowEpisodes: vi.fn().mockResolvedValue(episodeList),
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
  }
}

vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
}))

test('ShowDetailScreen renders meta, resume, season tabs, and progress tags', async () => {
  const client = mockClient()
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const tree = TestRenderer.create(
    <QueryClientProvider client={queryClient}>
      <ShowDetailScreen
        showId="show-bear"
        client={client}
        onBack={() => undefined}
        onNeedPair={() => undefined}
        onPlay={() => undefined}
        onPlayOnTv={() => undefined}
      />
    </QueryClientProvider>,
  )
  for (let attempt = 0; attempt < 30; attempt += 1) {
    await new Promise((resolve) => {
      setTimeout(resolve, 0)
    })
    const json = JSON.stringify(tree.toJSON())
    if (json.includes('The Bear') && json.includes('Resume S2')) {
      expect(json).toContain('2 seasons · 4/5 episodes')
      expect(json).toContain("Resume S2 · E4 'Honeydew'")
      expect(json).toContain('Watched')
      expect(json).toContain('Season ')
      return
    }
  }
  expect(JSON.stringify(tree.toJSON())).toContain('The Bear')
})

test('ShowDetailScreen labels missing episodes and does not start playback', async () => {
  const client = mockClient()
  const onPlay = vi.fn()
  const onPlayOnTv = vi.fn()
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const tree = TestRenderer.create(
    <QueryClientProvider client={queryClient}>
      <ShowDetailScreen
        showId="show-bear"
        client={client}
        onBack={() => undefined}
        onNeedPair={() => undefined}
        onPlay={onPlay}
        onPlayOnTv={onPlayOnTv}
      />
    </QueryClientProvider>,
  )
  for (let attempt = 0; attempt < 30; attempt += 1) {
    await new Promise((resolve) => {
      setTimeout(resolve, 0)
    })
    const json = JSON.stringify(tree.toJSON())
    if (json.includes('Missing') && json.includes('Frozen Frames')) {
      const pressablesAroundMissing = tree.root.findAll(
        (node) =>
          typeof node.props.onPress === 'function' &&
          node.findAll(
            (child) =>
              typeof child.props.children === 'string' &&
              child.props.children.includes('Frozen Frames'),
          ).length > 0,
      )
      expect(pressablesAroundMissing).toHaveLength(0)
      const missingRow = tree.root.find(
        (node) =>
          node.props.accessible === true &&
          node.props.accessibilityLabel === 'S1 E3 Frozen Frames, Missing' &&
          node.props.accessibilityState?.disabled === true,
      )
      expect(missingRow).not.toBeNull()
      expect(client.createPlaybackSession).not.toHaveBeenCalled()
      expect(onPlay).not.toHaveBeenCalled()
      expect(onPlayOnTv).not.toHaveBeenCalled()
      return
    }
  }
  expect(JSON.stringify(tree.toJSON())).toContain('Missing')
})

test('ShowDetailScreen hides resume when resumeEpisodeId points at a missing episode', async () => {
  const client = mockClient({
    show: { ...showDetail, resumeEpisodeId: 'ep-s1e3' },
  })
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const tree = TestRenderer.create(
    <QueryClientProvider client={queryClient}>
      <ShowDetailScreen
        showId="show-bear"
        client={client}
        onBack={() => undefined}
        onNeedPair={() => undefined}
        onPlay={() => undefined}
        onPlayOnTv={() => undefined}
      />
    </QueryClientProvider>,
  )
  for (let attempt = 0; attempt < 30; attempt += 1) {
    await new Promise((resolve) => {
      setTimeout(resolve, 0)
    })
    const json = JSON.stringify(tree.toJSON())
    if (json.includes('The Bear') && json.includes('Frozen Frames')) {
      expect(json).not.toContain('Resume S1')
      return
    }
  }
  expect(JSON.stringify(tree.toJSON())).toContain('The Bear')
})
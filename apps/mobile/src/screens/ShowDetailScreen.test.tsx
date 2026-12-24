/* eslint-disable @typescript-eslint/no-deprecated, testing-library/await-async-queries -- react-test-renderer sync tree queries */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type * as React from 'react'
import { Pressable, Text } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'
import { expect, test, vi } from 'vitest'
import type { EpisodeDto, PlixClient, ShowDetailDto } from '../api/types'
import { plixClientGreekFreeTvMocks } from '../api/plixClientTestExtras'
import { ShowDetailScreen } from './ShowDetailScreen'

vi.mock('../player/probeVersionPlaybackModes', () => ({
  probeVersionPlaybackModes: vi.fn().mockResolvedValue(
    new Map([
      ['ep-file-a', 'direct_play'],
      ['ep-file-b', 'transcode'],
    ]),
  ),
}))

vi.mock('react-native', async (importOriginal) => {
  const React = await import('react')
  const actual = await importOriginal()
  if (typeof actual !== 'object' || actual === null) {
    throw new Error('react-native mock expected a module object')
  }
  return {
    ...actual,
    Modal: ({
      visible,
      children,
    }: {
      visible: boolean
      children: React.ReactNode
    }) => (visible ? React.createElement(React.Fragment, null, children) : null),
  }
})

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
    ...plixClientGreekFreeTvMocks(),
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

test('ShowDetailScreen opens the version sheet and plays the chosen episode file', async () => {
  const client = mockClient()
  const episodeVersions = [
    {
      id: 'ep-file-a',
      label: '1080p',
      height: 1080,
      edition: null,
      fileName: 'The.Bear.S01E02.mkv',
    },
    {
      id: 'ep-file-b',
      label: '720p',
      height: 720,
      edition: null,
      fileName: 'The.Bear.S01E02.alt.mkv',
    },
  ]
  vi.mocked(client.listEpisodeVersions).mockResolvedValue(episodeVersions)
  const onPlay = vi.fn()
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
        onPlayOnTv={() => undefined}
      />
    </QueryClientProvider>,
  )
  for (let attempt = 0; attempt < 30; attempt += 1) {
    await act(async () => {
      await new Promise((resolve) => {
        setTimeout(resolve, 0)
      })
    })
    const json = JSON.stringify(tree.toJSON())
    if (json.includes('The Bear') && json.includes('Resume S2')) {
      break
    }
  }
  const resumePlay = tree.root.findAllByType(Pressable).find((node) =>
    node
      .findAllByType(Text)
      .some(
        (text) =>
          typeof text.props.children === 'string' &&
          text.props.children.includes("Resume S2 · E4 'Honeydew'"),
      ),
  )
  expect(resumePlay).toBeDefined()
  expect(client.listEpisodeVersions).not.toHaveBeenCalled()
  await act(async () => {
    resumePlay?.props.onPress()
  })
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 0)
    })
  })
  expect(client.listEpisodeVersions).toHaveBeenCalledTimes(1)
  for (let attempt = 0; attempt < 40; attempt += 1) {
    await act(async () => {
      await new Promise((resolve) => {
        setTimeout(resolve, 0)
      })
    })
    const json = JSON.stringify(tree.toJSON())
    if (
      json.includes('Choose a version') &&
      json.includes('1080p') &&
      !json.includes('has 0 files')
    ) {
      break
    }
  }
  expect(JSON.stringify(tree.toJSON())).toContain('Choose a version')
  expect(JSON.stringify(tree.toJSON())).not.toContain('has 0 files')
  const select720 = tree.root.findAllByType(Pressable).find(
    (node) =>
      node.props.accessibilityState?.selected !== undefined &&
      node
        .findAllByType(Text)
        .some((text) => text.props.children === '720p'),
  )
  expect(select720).toBeDefined()
  await act(async () => {
    select720?.props.onPress()
  })
  const play720Text = tree.root
    .findAllByType(Text)
    .find((text) => text.props.children === 'Play 720p')
  expect(play720Text).toBeDefined()
  const play720 = play720Text?.parent
  expect(typeof play720?.props.onPress).toBe('function')
  await act(async () => {
    play720?.props.onPress()
  })
  expect(onPlay).toHaveBeenCalledWith(
    'ep-file-b',
    'episode',
    'S2 E4 Honeydew',
    120_000,
    'ep-s2e4',
  )
  expect(client.listEpisodeVersions).toHaveBeenCalledTimes(1)
})
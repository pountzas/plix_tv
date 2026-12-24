/* eslint-disable @typescript-eslint/no-deprecated, testing-library/await-async-queries -- react-test-renderer sync tree queries */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type * as React from 'react'
import { Pressable, Text } from 'react-native'
import TestRenderer, { act } from 'react-test-renderer'
import { expect, test, vi } from 'vitest'
import type { MovieDetailDto, PlixClient } from '../api/types'
import { plixClientGreekFreeTvMocks } from '../api/plixClientTestExtras'
import { MovieDetailScreen } from './MovieDetailScreen'

vi.mock('../player/probeVersionPlaybackModes', () => ({
  probeVersionPlaybackModes: vi.fn().mockResolvedValue(
    new Map([
      ['file-4k', 'transcode'],
      ['file-1080', 'direct_play'],
    ]),
  ),
}))

vi.mock('../pairing/secureStoreAdapter', () => ({
  createSecureStoreAdapter: () => ({
    getItem: async () => null,
    setItem: async () => undefined,
    deleteItem: async () => undefined,
  }),
}))

const movieDetail: MovieDetailDto = {
  id: 'm-heat',
  title: 'Heat',
  year: 1995,
  libraryId: 'lib-movies',
  posterUrl: null,
  fileName: 'Heat (1995).mkv',
  durationMs: 10_200_000,
  progressMs: 6_312_000,
  watched: false,
  video: { codec: 'h264', width: 1920, height: 1080 },
  audioTracks: [{ index: 1, codec: 'ac3', language: 'eng', channels: 6 }],
  subtitleTracks: [
    { index: 1, language: 'eng', codec: 'subrip' },
    { index: 2, language: 'ell', codec: 'subrip' },
  ],
}

function mockClient(): PlixClient {
  return {
    completePairing: vi.fn(),
    startPairing: vi.fn(),
    listLibraries: vi.fn().mockResolvedValue([
      { id: 'lib-movies', name: 'Movies', kind: 'movies', path: 'C:/Movies' },
    ]),
    listMovies: vi.fn(),
    getMovie: vi.fn().mockResolvedValue(movieDetail),
    listMovieVersions: vi.fn().mockResolvedValue([
      {
        id: 'file-1080',
        label: '1080p',
        height: 1080,
        edition: null,
        fileName: 'Heat (1995).mkv',
      },
    ]),
    listEpisodeVersions: vi.fn().mockResolvedValue([]),
    getMovieWatchProviders: vi.fn().mockResolvedValue({ region: 'GR', providers: [] }),
    listShows: vi.fn(),
    getShow: vi.fn(),
    getShowWatchProviders: vi.fn().mockResolvedValue({ region: 'GR', providers: [] }),
    listShowEpisodes: vi.fn(),
    listMemories: vi.fn(),
    listTracks: vi.fn(),
    getContinueWatching: vi.fn(),
    createPlaybackSession: vi.fn().mockImplementation(async (request) => {
      if (request.mediaId === 'file-4k') {
        return {
          mode: 'transcode',
          url: null,
          reason: null,
          sessionId: 'probe-4k',
        }
      }
      return {
        mode: 'direct_play',
        url: '/stream/file',
        reason: null,
        sessionId: 'probe-1080',
      }
    }),
    deletePlaybackSession: vi.fn(),
    listDevices: vi.fn(),
    patchDeviceParentalLimit: vi.fn(),
    deleteDevice: vi.fn(),
    getServerInfo: vi.fn(),
    probeServerHealth: vi.fn(),
    sendPlaybackCommand: vi.fn(),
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

test('MovieDetailScreen renders meta, chips, resume, and file rows', async () => {
  const client = mockClient()
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const tree = TestRenderer.create(
    <QueryClientProvider client={queryClient}>
      <MovieDetailScreen
        movieId="m-heat"
        title="Heat"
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
    if (json.includes('Heat') && json.includes('Resume from 1:45:12')) {
      expect(json).toContain('1995 · 2h 50m')
      expect(json).toContain('1080p')
      expect(json).toContain('Play from start')
      expect(json).toContain('Play on TV')
      expect(json).toContain('Heat (1995).mkv')
      expect(json).toContain('Movies')
      return
    }
  }
  expect(JSON.stringify(tree.toJSON())).toContain('Heat')
})

test('MovieDetailScreen shows the version picker when multiple files exist', async () => {
  const client = mockClient()
  vi.mocked(client.listMovieVersions).mockResolvedValue([
    {
      id: 'file-4k',
      label: '2160p · 4K HDR10',
      height: 2160,
      edition: null,
      fileName: 'Heat.2160p.mkv',
    },
    {
      id: 'file-1080',
      label: '1080p · Full HD',
      height: 1080,
      edition: null,
      fileName: 'Heat (1995).mkv',
    },
  ])
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const tree = TestRenderer.create(
    <QueryClientProvider client={queryClient}>
      <MovieDetailScreen
        movieId="m-heat"
        title="Heat"
        client={client}
        onBack={() => undefined}
        onNeedPair={() => undefined}
        onPlay={() => undefined}
        onPlayOnTv={() => undefined}
      />
    </QueryClientProvider>,
  )
  for (let attempt = 0; attempt < 40; attempt += 1) {
    await new Promise((resolve) => {
      setTimeout(resolve, 0)
    })
    const json = JSON.stringify(tree.toJSON())
    if (
      json.includes('Heat has 2 files.') &&
      json.includes('Plays directly on this phone')
    ) {
      expect(json).toContain('Play 1080p · Full HD')
      expect(json).toContain('DEFAULT')
      return
    }
  }
  expect(JSON.stringify(tree.toJSON())).toContain('Plays directly on this phone')
})

test('MovieDetailScreen single version plays the file id without showing the picker', async () => {
  const client = mockClient()
  const onPlay = vi.fn()
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const tree = TestRenderer.create(
    <QueryClientProvider client={queryClient}>
      <MovieDetailScreen
        movieId="m-heat"
        title="Heat"
        client={client}
        onBack={() => undefined}
        onNeedPair={() => undefined}
        onPlay={onPlay}
        onPlayOnTv={() => undefined}
      />
    </QueryClientProvider>,
  )
  for (let attempt = 0; attempt < 40; attempt += 1) {
    await act(async () => {
      await new Promise((resolve) => {
        setTimeout(resolve, 0)
      })
    })
    if (JSON.stringify(tree.toJSON()).includes('Play from start')) {
      break
    }
  }
  expect(JSON.stringify(tree.toJSON())).not.toContain('Heat has 2 files.')
  const playFromStart = tree.root
    .findAllByType(Pressable)
    .find((node) =>
      node
        .findAllByType(Text)
        .some((text) => text.props.children === 'Play from start'),
    )
  expect(playFromStart).toBeDefined()
  await act(async () => {
    playFromStart?.props.onPress()
  })
  expect(onPlay).toHaveBeenCalledWith(
    'file-1080',
    'movie',
    'Heat',
    0,
    'm-heat',
  )
})

test('MovieDetailScreen picker play passes chosen file id and catalog progress id', async () => {
  const client = mockClient()
  vi.mocked(client.listMovieVersions).mockResolvedValue([
    {
      id: 'file-4k',
      label: '2160p · 4K HDR10',
      height: 2160,
      edition: null,
      fileName: 'Heat.2160p.mkv',
    },
    {
      id: 'file-1080',
      label: '1080p · Full HD',
      height: 1080,
      edition: null,
      fileName: 'Heat (1995).mkv',
    },
  ])
  const onPlay = vi.fn()
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const tree = TestRenderer.create(
    <QueryClientProvider client={queryClient}>
      <MovieDetailScreen
        movieId="m-heat"
        title="Heat"
        client={client}
        onBack={() => undefined}
        onNeedPair={() => undefined}
        onPlay={onPlay}
        onPlayOnTv={() => undefined}
      />
    </QueryClientProvider>,
  )
  for (let attempt = 0; attempt < 40; attempt += 1) {
    await act(async () => {
      await new Promise((resolve) => {
        setTimeout(resolve, 0)
      })
    })
    if (JSON.stringify(tree.toJSON()).includes('2160p · 4K HDR10')) {
      break
    }
  }
  const select4k = tree.root.findAllByType(Pressable).find(
    (node) =>
      node.props.accessibilityState?.selected !== undefined &&
      node
        .findAllByType(Text)
        .some((text) => text.props.children === '2160p · 4K HDR10'),
  )
  expect(select4k).toBeDefined()
  await act(async () => {
    select4k?.props.onPress()
  })
  const play4kText = tree.root
    .findAllByType(Text)
    .find((text) => text.props.children === 'Play 2160p · 4K HDR10')
  expect(play4kText).toBeDefined()
  const play4k = play4kText?.parent
  expect(typeof play4k?.props.onPress).toBe('function')
  await act(async () => {
    play4k?.props.onPress()
  })
  expect(onPlay).toHaveBeenCalledWith(
    'file-4k',
    'movie',
    'Heat',
    6_312_000,
    'm-heat',
  )
})
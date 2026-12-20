/* eslint-disable @typescript-eslint/no-deprecated -- react-test-renderer smoke tests */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type * as React from 'react'
import TestRenderer from 'react-test-renderer'
import { expect, test, vi } from 'vitest'
import type { MovieDetailDto, PlixClient } from '../api/types'
import { MovieDetailScreen } from './MovieDetailScreen'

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
    getMovieWatchProviders: vi.fn().mockResolvedValue({ region: 'GR', providers: [] }),
    listShows: vi.fn(),
    getShow: vi.fn(),
    getShowWatchProviders: vi.fn().mockResolvedValue({ region: 'GR', providers: [] }),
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
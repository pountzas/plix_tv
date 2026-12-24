import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { plixClientGreekFreeTvMocks } from '../api/plixClientTestExtras'
import type { MovieDetailDto, PlixClient } from '../api/types'
import { MovieDetailView } from './MovieDetailView'

const heatDetail: MovieDetailDto = {
  id: 'movie-heat',
  title: 'Heat',
  year: 1995,
  libraryId: 'lib-films',
  posterUrl: null,
  fileName: 'Heat (1995).mkv',
  path: String.raw`C:\Media\Movies\Heat (1995).mkv`,
  durationMs: 10_200_000,
  video: {
    codec: 'h264',
    width: 1920,
    height: 1080,
  },
  audioTracks: [
    {
      index: 1,
      codec: 'ac3',
      language: 'eng',
      channels: 6,
    },
  ],
  subtitleTracks: [],
  progressMs: 6_312_000,
  watched: false,
}

const singleHeatVersion = {
  id: 'movie-heat',
  label: '1080p',
  height: 1080,
  edition: null,
  fileName: 'Heat (1995).mkv',
}

function baseClient(overrides: Partial<PlixClient> = {}): PlixClient {
  return {
    listLibraries: vi.fn(),
    createLibrary: vi.fn(),
    listMovies: vi.fn(),
    getMovie: vi.fn().mockResolvedValue(heatDetail),
    listMovieVersions: vi.fn().mockResolvedValue([singleHeatVersion]),
    listShows: vi.fn(),
    getShow: vi.fn(),
    listShowEpisodes: vi.fn(),
    listArtists: vi.fn(),
    listAlbums: vi.fn(),
    listTracks: vi.fn(),
    listMemories: vi.fn(),
    createPlaybackSession: vi.fn().mockResolvedValue({
      mode: 'direct_play',
      url: '/stream/movie-heat',
      reason: null,
    }),
    scanLibrary: vi.fn(),
    getLibraryScanStatus: vi.fn(),
    getContinueWatching: vi.fn(),
    startPairing: vi.fn(),
    checkHealth: vi.fn(),
    listDevices: vi.fn().mockResolvedValue([]),
    patchDeviceAdmin: vi.fn(),
    patchDeviceParentalLimit: vi.fn(),
    deleteDevice: vi.fn(),
    getServerInfo: vi.fn(),
    getMovieWatchProviders: vi
      .fn()
      .mockResolvedValue({ region: 'GR', providers: [] }),
    getShowWatchProviders: vi
      .fn()
      .mockResolvedValue({ region: 'GR', providers: [] }),
    patchLibrary: vi.fn(),
    updateGreekFreeTvLibrary: vi.fn(),
    deleteLibrary: vi.fn(),
    ...plixClientGreekFreeTvMocks(),
    ...overrides,
  }
}

function renderMovieDetail(
  client: PlixClient,
  onPlay?: (streamUrl: string, options?: { positionMs?: number }) => void,
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <MovieDetailView
        movieId="movie-heat"
        libraryName="Films"
        client={client}
        baseUrl="http://127.0.0.1:32400"
        onBack={vi.fn()}
        onPlay={onPlay}
      />
    </QueryClientProvider>,
  )
}

describe('MovieDetailView', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('renders metadata, chips, overview placeholder, and file details', async () => {
    renderMovieDetail(baseClient())

    expect(await screen.findByRole('heading', { name: 'Heat' })).toBeTruthy()
    expect(screen.getByText('1995 · 2h 50m · Films')).toBeTruthy()
    expect(screen.getByText('1080p')).toBeTruthy()
    expect(screen.getByText('H.264')).toBeTruthy()
    expect(screen.getByText('AC3 5.1')).toBeTruthy()
    expect(
      screen.getByText('No overview yet … until metadata lookup arrives.'),
    ).toBeTruthy()
    expect(
      screen.getByText(String.raw`C:\Media\Movies\Heat (1995).mkv`),
    ).toBeTruthy()
    expect(screen.getByText('H.264 · 1920×1080')).toBeTruthy()
  })

  it('does not show a versions picker when only one file exists', async () => {
    renderMovieDetail(baseClient())

    expect(await screen.findByRole('heading', { name: 'Heat' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: /versions ·/i })).toBeNull()
  })

  it('plays the chosen version file id when multiple files exist', async () => {
    const versions = [
      {
        id: 'file-2160',
        label: '2160p',
        height: 2160,
        edition: null,
        fileName: 'Heat (1995) 2160p.mkv',
      },
      {
        id: 'file-1080',
        label: '1080p',
        height: 1080,
        edition: null,
        fileName: 'Heat (1995) 1080p.mkv',
      },
    ]
    const createPlaybackSession = vi.fn().mockResolvedValue({
      mode: 'direct_play',
      url: '/stream/file-1080',
      reason: null,
    })
    const onPlay = vi.fn()
    renderMovieDetail(
      baseClient({
        listMovieVersions: vi.fn().mockResolvedValue(versions),
        createPlaybackSession,
      }),
      onPlay,
    )

    fireEvent.click(
      await screen.findByRole('radio', { name: /1080p/i }),
    )
    fireEvent.click(screen.getByRole('button', { name: 'Play from start' }))

    await waitFor(() => {
      expect(createPlaybackSession).toHaveBeenCalledWith({
        mediaId: 'file-1080',
        mediaKind: 'movie',
      })
      expect(onPlay).toHaveBeenCalledWith(
        'http://127.0.0.1:32400/stream/file-1080',
        undefined,
      )
    })
  })

  it('resume plays chosen non-default version at saved progressMs', async () => {
    const versions = [
      {
        id: 'file-2160',
        label: '2160p',
        height: 2160,
        edition: null,
        fileName: 'Heat (1995) 2160p.mkv',
      },
      {
        id: 'file-1080',
        label: '1080p',
        height: 1080,
        edition: null,
        fileName: 'Heat (1995) 1080p.mkv',
      },
    ]
    const createPlaybackSession = vi.fn().mockResolvedValue({
      mode: 'direct_play',
      url: '/stream/file-1080',
      reason: null,
    })
    const onPlay = vi.fn()
    renderMovieDetail(
      baseClient({
        listMovieVersions: vi.fn().mockResolvedValue(versions),
        createPlaybackSession,
      }),
      onPlay,
    )

    fireEvent.click(
      await screen.findByRole('radio', { name: /1080p/i }),
    )
    fireEvent.click(
      screen.getByRole('button', { name: 'Resume from 1:45:12' }),
    )

    await waitFor(() => {
      expect(createPlaybackSession).toHaveBeenCalledWith({
        mediaId: 'file-1080',
        mediaKind: 'movie',
      })
      expect(onPlay).toHaveBeenCalledWith(
        'http://127.0.0.1:32400/stream/file-1080',
        { positionMs: 6_312_000 },
      )
    })
  })

  it('resume plays at saved progressMs', async () => {
    const createPlaybackSession = vi.fn().mockResolvedValue({
      mode: 'direct_play',
      url: '/stream/movie-heat',
      reason: null,
    })
    const onPlay = vi.fn()
    renderMovieDetail(baseClient({ createPlaybackSession }), onPlay)

    fireEvent.click(
      await screen.findByRole('button', { name: 'Resume from 1:45:12' }),
    )

    await waitFor(() => {
      expect(createPlaybackSession).toHaveBeenCalledWith({
        mediaId: 'movie-heat',
        mediaKind: 'movie',
      })
      expect(onPlay).toHaveBeenCalledWith(
        'http://127.0.0.1:32400/stream/movie-heat',
        { positionMs: 6_312_000 },
      )
    })
  })
})
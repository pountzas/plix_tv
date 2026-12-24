import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { plixClientGreekFreeTvMocks } from '../api/plixClientTestExtras'
import type { EpisodeDto, PlixClient, ShowDetailDto } from '../api/types'
import { ShowDetailView } from './ShowDetailView'

const showDetail: ShowDetailDto = {
  id: 'show-bear',
  title: 'The Bear',
  libraryId: 'lib-tv',
  posterUrl: null,
  seasonCount: 2,
  episodeCount: 4,
  expectedEpisodeCount: 5,
  seasons: [
    { seasonNumber: 1, episodeCount: 2, expectedEpisodeCount: 3 },
    { seasonNumber: 2, episodeCount: 2, expectedEpisodeCount: 2 },
  ],
  resumeEpisodeId: 'ep-s2e4',
}

const episodes: EpisodeDto[] = [
  {
    id: 'ep-s1e1',
    seasonNumber: 1,
    episodeNumber: 1,
    title: 'Pilot',
    missing: false,
    progressMs: 0,
    watched: false,
    durationMs: null,
  },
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
    id: 'ep-s1e3-missing',
    seasonNumber: 1,
    episodeNumber: 3,
    title: 'Sundae',
    missing: true,
    progressMs: 0,
    watched: false,
    durationMs: null,
  },
  {
    id: 'ep-s2e3',
    seasonNumber: 2,
    episodeNumber: 3,
    title: 'Menus',
    missing: false,
    progressMs: 0,
    watched: false,
    durationMs: null,
  },
  {
    id: 'ep-s2e4',
    seasonNumber: 2,
    episodeNumber: 4,
    title: 'Forks',
    missing: false,
    progressMs: 120_000,
    watched: false,
    durationMs: 3_600_000,
  },
]

function baseClient(overrides: Partial<PlixClient> = {}): PlixClient {
  return {
    listLibraries: vi.fn(),
    createLibrary: vi.fn(),
    listMovies: vi.fn(),
    getMovie: vi.fn(),
    listMovieVersions: vi.fn().mockResolvedValue([]),
    listShows: vi.fn(),
    getShow: vi.fn().mockResolvedValue(showDetail),
    listShowEpisodes: vi.fn().mockResolvedValue(episodes),
    listArtists: vi.fn(),
    listAlbums: vi.fn(),
    listTracks: vi.fn(),
    listMemories: vi.fn(),
    createPlaybackSession: vi.fn().mockResolvedValue({
      mode: 'direct_play',
      url: '/stream/ep-s2e4',
      reason: null,
    }),
    scanLibrary: vi.fn(),
    getLibraryScanStatus: vi.fn(),
    getContinueWatching: vi.fn().mockResolvedValue([]),
    startPairing: vi.fn(),
    checkHealth: vi.fn(),
    listDevices: vi.fn().mockResolvedValue([]),
    patchDeviceAdmin: vi.fn(),
    patchDeviceParentalLimit: vi.fn(),
    deleteDevice: vi.fn(),
    getServerInfo: vi.fn().mockResolvedValue({
      name: 'NIKOS-PC',
      version: '0.1.0',
      apiVersion: '1',
    }),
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

function renderShowDetail(client: PlixClient, onPlay = vi.fn()) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <ShowDetailView
        showId="show-bear"
        client={client}
        baseUrl="http://127.0.0.1:32400"
        onBack={() => {}}
        onPlay={onPlay}
      />
    </QueryClientProvider>,
  )
}

describe('ShowDetailView', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('renders header meta, resume, season tabs, and progress tags', async () => {
    renderShowDetail(baseClient())

    expect(await screen.findByRole('heading', { name: 'The Bear' })).toBeTruthy()
    expect(screen.getByText('2 seasons · 4/5 episodes')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Resume S2 E4' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Play from start' })).toBeTruthy()
    expect(screen.getByRole('tab', { name: 'Season 1', selected: true })).toBeTruthy()
    expect(screen.getByText('Watched')).toBeTruthy()

    fireEvent.click(screen.getByRole('tab', { name: 'Season 2' }))
    expect(screen.getByText('S2 E4 Forks')).toBeTruthy()
    expect(screen.getByText('58m left')).toBeTruthy()
    expect(screen.queryByText('S1 E1 Pilot')).toBeNull()
  })

  it('plays an episode with mediaKind episode', async () => {
    const createPlaybackSession = vi.fn().mockResolvedValue({
      mode: 'direct_play',
      url: '/stream/ep-s2e3',
      reason: null,
    })
    const onPlay = vi.fn()
    renderShowDetail(baseClient({ createPlaybackSession }), onPlay)

    fireEvent.click(await screen.findByRole('tab', { name: 'Season 2' }))
    fireEvent.click(screen.getByRole('button', { name: 'Play S2 E3 Menus' }))

    await waitFor(() => {
      expect(createPlaybackSession).toHaveBeenCalledWith({
        mediaId: 'ep-s2e3',
        mediaKind: 'episode',
      })
      expect(onPlay).toHaveBeenCalledWith(
        'http://127.0.0.1:32400/stream/ep-s2e3',
        undefined,
      )
    })
  })

  it('shows an alert when playback session creation fails', async () => {
    renderShowDetail(
      baseClient({
        createPlaybackSession: vi
          .fn()
          .mockRejectedValue(new Error('session failed')),
      }),
    )

    fireEvent.click(
      await screen.findByRole('button', { name: 'Play from start' }),
    )

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Could not start playback',
    )
  })

  it('shows an alert when the session is unavailable', async () => {
    renderShowDetail(
      baseClient({
        createPlaybackSession: vi.fn().mockResolvedValue({
          mode: 'unavailable',
          url: null,
          reason: 'No codec',
        }),
      }),
    )

    fireEvent.click(
      await screen.findByRole('button', { name: 'Play from start' }),
    )

    expect((await screen.findByRole('alert')).textContent).toContain('No codec')
  })

  it('disables play buttons while a session is pending', async () => {
    let resolveSession: (value: unknown) => void = () => {}
    const sessionPromise = new Promise((resolve) => {
      resolveSession = resolve
    })
    renderShowDetail(
      baseClient({
        createPlaybackSession: vi.fn().mockReturnValue(sessionPromise),
      }),
    )

    const playButton = await screen.findByRole('button', {
      name: 'Play from start',
    })
    fireEvent.click(playButton)

    expect((playButton as HTMLButtonElement).disabled).toBe(true)
    resolveSession({
      mode: 'direct_play',
      url: '/stream/ep-s1e1',
      reason: null,
    })
    await waitFor(() => {
      expect((playButton as HTMLButtonElement).disabled).toBe(false)
    })
  })

  it('shows the new server name in missing copy after baseUrl changes', async () => {
    const getServerInfo = vi
      .fn()
      .mockResolvedValueOnce({
        name: 'NIKOS-PC',
        version: '0.1.0',
        apiVersion: '1',
      })
      .mockResolvedValueOnce({
        name: 'OTHER-PC',
        version: '0.1.0',
        apiVersion: '1',
      })
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    const client = baseClient({ getServerInfo })
    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <ShowDetailView
          showId="show-bear"
          client={client}
          baseUrl="http://127.0.0.1:32400"
          onBack={() => {}}
          onPlay={vi.fn()}
        />
      </QueryClientProvider>,
    )

    expect(
      await screen.findByText('Not on NIKOS-PC, from TMDB'),
    ).toBeTruthy()

    rerender(
      <QueryClientProvider client={queryClient}>
        <ShowDetailView
          showId="show-bear"
          client={client}
          baseUrl="http://192.168.1.50:32400"
          onBack={() => {}}
          onPlay={vi.fn()}
        />
      </QueryClientProvider>,
    )

    expect(await screen.findByText('Not on OTHER-PC, from TMDB')).toBeTruthy()
    expect(getServerInfo).toHaveBeenCalledTimes(2)
  })

  it('skips resume when resumeEpisodeId points at a missing episode', async () => {
    const createPlaybackSession = vi.fn().mockResolvedValue({
      mode: 'direct_play',
      url: '/stream/ep-s1e1',
      reason: null,
    })
    renderShowDetail(
      baseClient({
        getShow: vi.fn().mockResolvedValue({
          ...showDetail,
          resumeEpisodeId: 'ep-s1e3-missing',
        }),
        createPlaybackSession,
      }),
    )

    expect(await screen.findByRole('heading', { name: 'The Bear' })).toBeTruthy()
    expect(screen.getByText('2 seasons · 4/5 episodes')).toBeTruthy()
    expect(screen.getByText('Missing')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Resume/ })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Play from start' }))

    await waitFor(() => {
      expect(createPlaybackSession).toHaveBeenCalledWith({
        mediaId: 'ep-s1e1',
        mediaKind: 'episode',
      })
    })
  })

  it('resume plays the saved episode at progressMs', async () => {
    const createPlaybackSession = vi.fn().mockResolvedValue({
      mode: 'direct_play',
      url: '/stream/ep-s2e4',
      reason: null,
    })
    const onPlay = vi.fn()
    renderShowDetail(baseClient({ createPlaybackSession }), onPlay)

    fireEvent.click(
      await screen.findByRole('button', { name: 'Resume S2 E4' }),
    )

    await waitFor(() => {
      expect(createPlaybackSession).toHaveBeenCalledWith({
        mediaId: 'ep-s2e4',
        mediaKind: 'episode',
      })
      expect(onPlay).toHaveBeenCalledWith(
        'http://127.0.0.1:32400/stream/ep-s2e4',
        { positionMs: 120_000 },
      )
    })
  })
})
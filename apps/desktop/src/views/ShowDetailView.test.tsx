import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { EpisodeDto, PlixClient, ShowDetailDto } from '../api/types'
import { ShowDetailView } from './ShowDetailView'

const showDetail: ShowDetailDto = {
  id: 'show-bear',
  title: 'The Bear',
  libraryId: 'lib-tv',
  posterUrl: null,
  seasonCount: 2,
  episodeCount: 4,
  seasons: [
    { seasonNumber: 1, episodeCount: 2 },
    { seasonNumber: 2, episodeCount: 2 },
  ],
  resumeEpisodeId: 'ep-s2e4',
}

const episodes: EpisodeDto[] = [
  {
    id: 'ep-s1e1',
    seasonNumber: 1,
    episodeNumber: 1,
    title: 'Pilot',
    progressMs: 0,
    watched: false,
  },
  {
    id: 'ep-s1e2',
    seasonNumber: 1,
    episodeNumber: 2,
    title: null,
    progressMs: 0,
    watched: true,
  },
  {
    id: 'ep-s2e3',
    seasonNumber: 2,
    episodeNumber: 3,
    title: 'Menus',
    progressMs: 0,
    watched: false,
  },
  {
    id: 'ep-s2e4',
    seasonNumber: 2,
    episodeNumber: 4,
    title: 'Forks',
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
    listShows: vi.fn(),
    getShow: vi.fn().mockResolvedValue(showDetail),
    listShowEpisodes: vi.fn().mockResolvedValue(episodes),
    listArtists: vi.fn(),
    listAlbums: vi.fn(),
    listTracks: vi.fn(),
    createPlaybackSession: vi.fn().mockResolvedValue({
      mode: 'direct_play',
      url: '/stream/ep-s2e4',
      reason: null,
    }),
    scanLibrary: vi.fn(),
    startPairing: vi.fn(),
    checkHealth: vi.fn(),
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
    expect(screen.getByText('2 seasons · 4 episodes')).toBeTruthy()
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
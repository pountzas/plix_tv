import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type {
  ContinueWatchingItemDto,
  MovieDetailDto,
  MovieDto,
  PlixClient,
} from '../api/types'
import { plixClientGreekFreeTvMocks } from '../api/plixClientTestExtras'
import { usePlayerChromeStore } from '../stores/playerChromeStore'
import { LibraryView } from './LibraryView'

function movieDetailFromListItem(movie: MovieDto): MovieDetailDto {
  return {
    ...movie,
    fileName: `${movie.title}.mkv`,
    durationMs: null,
    video: null,
    audioTracks: [],
    subtitleTracks: [],
    progressMs: 0,
    watched: false,
  }
}

function baseClient(overrides: Partial<PlixClient> = {}): PlixClient {
  return {
    listLibraries: vi.fn().mockResolvedValue([
      {
        id: 'lib-films',
        name: 'Films',
        kind: 'movies',
        path: 'C:\\Media\\Movies',
        hidden: false,
      },
    ]),
    createLibrary: vi.fn(),
    listMovies: vi.fn().mockResolvedValue([]),
    getMovie: vi.fn().mockImplementation(async (movieId: string) => {
      const movies = await Promise.resolve(sampleMovies)
      const movie = movies.find((row) => row.id === movieId)
      if (movie == null) {
        throw new Error(`unknown movie ${movieId}`)
      }
      return movieDetailFromListItem(movie)
    }),
    listMovieVersions: vi.fn().mockResolvedValue([]),
    listShows: vi.fn(),
    getShow: vi.fn(),
    listShowEpisodes: vi.fn(),
    listArtists: vi.fn(),
    listAlbums: vi.fn(),
    listTracks: vi.fn().mockResolvedValue([]),
    listMemories: vi.fn().mockResolvedValue([]),
    createPlaybackSession: vi.fn(),
    scanLibrary: vi.fn(),
    getLibraryScanStatus: vi.fn(),
    getContinueWatching: vi.fn().mockResolvedValue([]),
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

function renderLibraryView(client: PlixClient) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <LibraryView client={client} baseUrl="http://127.0.0.1:32400" />
    </QueryClientProvider>,
  )
}

const sampleMovies: MovieDto[] = [
  {
    id: 'movie-heat',
    title: 'Heat',
    year: 1995,
    libraryId: 'lib-films',
    posterUrl: '/images/heat',
  },
  {
    id: 'movie-ronin',
    title: 'Ronin',
    year: 1998,
    libraryId: 'lib-films',
    posterUrl: null,
  },
  {
    id: 'movie-arc',
    title: 'Arcane',
    year: 2000,
    libraryId: 'lib-films',
    posterUrl: null,
  },
]

const continueWatching: ContinueWatchingItemDto[] = [
  {
    mediaId: 'movie-heat',
    mediaKind: 'movie',
    title: 'Heat',
    positionMs: 6_312_000,
    durationMs: 10_800_000,
    posterUrl: '/images/heat',
  },
  {
    mediaId: 'ep-s2e4',
    mediaKind: 'episode',
    title: 'Honeydew',
    showTitle: 'The Bear',
    seasonNumber: 2,
    episodeNumber: 4,
    positionMs: 90_000,
    durationMs: 3_600_000,
    posterUrl: null,
  },
]

describe('LibraryView', () => {
  afterEach(() => {
    usePlayerChromeStore.setState({
      streamUrl: null,
      playbackStartMs: null,
      playbackContext: null,
    })
    vi.restoreAllMocks()
  })

  it('shows library header, search, sort, poster grid, and continue watching', async () => {
    renderLibraryView(
      baseClient({
        listMovies: vi.fn().mockResolvedValue(sampleMovies),
        getContinueWatching: vi.fn().mockResolvedValue(continueWatching),
      }),
    )

    expect(
      await screen.findByRole('heading', {
        name: /Movies · 3 movies · Films · C:\\Media\\Movies/,
      }),
    ).toBeTruthy()
    expect(screen.getByLabelText('Search movies')).toBeTruthy()
    expect(screen.getByLabelText('Sort movies')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Continue watching' })).toBeTruthy()
    expect(screen.getByText('Heat · 1995 · resume 1:45:12')).toBeTruthy()
    expect(screen.getByText('The Bear · S2 E4')).toBeTruthy()
    const openButtons = screen.getAllByRole('button', { name: /Open movie/ })
    expect(openButtons[0].textContent).toContain('Arcane')
    expect(openButtons[1].textContent).toContain('Heat')
  })

  it('filters movies with search and updates matching count', async () => {
    renderLibraryView(
      baseClient({
        listMovies: vi.fn().mockResolvedValue(sampleMovies),
      }),
    )
    await screen.findByRole('heading', { name: /Movies · 3 movies/ })

    fireEvent.change(screen.getByLabelText('Search movies'), {
      target: { value: 'ron' },
    })

    expect(screen.getAllByRole('button', { name: /Open movie/ }).length).toBe(1)
    expect(screen.getByText('Ronin')).toBeTruthy()
    expect(screen.getByText('1 matching')).toBeTruthy()
  })

  it('does not start playback when a poster card is clicked', async () => {
    const createPlaybackSession = vi.fn()
    renderLibraryView(
      baseClient({
        listMovies: vi.fn().mockResolvedValue(sampleMovies),
        createPlaybackSession,
      }),
    )

    fireEvent.click(
      await screen.findByRole('button', { name: 'Open movie Heat' }),
    )

    expect(
      await screen.findByRole('heading', { name: 'Heat' }),
    ).toBeTruthy()
    expect(createPlaybackSession).not.toHaveBeenCalled()
  })

  it('resumes continue-watching items with saved position', async () => {
    const createPlaybackSession = vi.fn().mockResolvedValue({
      mode: 'direct_play',
      url: '/stream/heat',
      reason: null,
    })
    renderLibraryView(
      baseClient({
        listMovies: vi.fn().mockResolvedValue(sampleMovies),
        getContinueWatching: vi.fn().mockResolvedValue(continueWatching),
        createPlaybackSession,
      }),
    )

    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Resume Heat',
      }),
    )

    await waitFor(() => {
      expect(createPlaybackSession).toHaveBeenCalledWith({
        mediaId: 'movie-heat',
        mediaKind: 'movie',
      })
      expect(usePlayerChromeStore.getState().streamUrl).toBe(
        'http://127.0.0.1:32400/stream/heat',
      )
      expect(usePlayerChromeStore.getState().playbackStartMs).toBe(6_312_000)
    })
  })

  it('shows music tracks and updates the player section when a track plays', async () => {
    const createPlaybackSession = vi.fn().mockResolvedValue({
      mode: 'direct_play',
      url: '/stream/track-1',
      reason: null,
    })
    renderLibraryView(
      baseClient({
        listMovies: vi.fn().mockResolvedValue(sampleMovies),
        listTracks: vi.fn().mockResolvedValue([
          {
            id: 'track-1',
            libraryId: 'lib-music',
            artistId: 'artist-1',
            albumId: 'album-1',
            title: 'So What',
            trackNumber: 1,
            path: '/music/so-what.flac',
          },
        ]),
        createPlaybackSession,
      }),
    )

    expect(await screen.findByRole('heading', { name: 'Music' })).toBeTruthy()
    fireEvent.click(
      await screen.findByRole('button', { name: 'Play So What' }),
    )

    await waitFor(() => {
      expect(usePlayerChromeStore.getState().streamUrl).toBe(
        'http://127.0.0.1:32400/stream/track-1',
      )
      expect(screen.getByTestId('embedded-video-surface')).toBeTruthy()
    })
  })

  it('shows scan failed when scanLibrary rejects', async () => {
    renderLibraryView(
      baseClient({
        listMovies: vi.fn().mockResolvedValue(sampleMovies),
        scanLibrary: vi.fn().mockRejectedValue(new Error('boom')),
      }),
    )

    fireEvent.click(await screen.findByRole('button', { name: 'Scan Films' }))

    expect((await screen.findByRole('alert')).textContent).toBe('Scan failed')
  })

  it('shows resume error when continue watching playback is rejected', async () => {
    renderLibraryView(
      baseClient({
        listMovies: vi.fn().mockResolvedValue(sampleMovies),
        getContinueWatching: vi.fn().mockResolvedValue(continueWatching),
        createPlaybackSession: vi.fn().mockRejectedValue(new Error('nope')),
      }),
    )

    fireEvent.click(await screen.findByRole('button', { name: 'Resume Heat' }))

    expect((await screen.findByRole('alert')).textContent).toBe(
      "Couldn't resume Heat",
    )
  })

  it('shows resume error when continue watching playback is unavailable', async () => {
    renderLibraryView(
      baseClient({
        listMovies: vi.fn().mockResolvedValue(sampleMovies),
        getContinueWatching: vi.fn().mockResolvedValue(continueWatching),
        createPlaybackSession: vi.fn().mockResolvedValue({
          mode: 'unavailable',
          url: null,
          reason: null,
        }),
      }),
    )

    fireEvent.click(await screen.findByRole('button', { name: 'Resume Heat' }))

    expect((await screen.findByRole('alert')).textContent).toBe(
      "Couldn't resume Heat",
    )
  })

  it('scan button triggers scanLibrary for the movies library', async () => {
    const scanLibrary = vi.fn().mockResolvedValue({
      filesSeen: 1,
      moviesUpserted: 1,
      episodesUpserted: 0,
    })
    renderLibraryView(
      baseClient({
        listMovies: vi.fn().mockResolvedValue(sampleMovies),
        scanLibrary,
      }),
    )

    fireEvent.click(
      await screen.findByRole('button', { name: 'Scan Films' }),
    )

    await waitFor(() => {
      expect(scanLibrary).toHaveBeenCalledWith('lib-films')
    })
  })
})
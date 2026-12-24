import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PlixClient } from '../api/types'
import { useAppViewStore } from '../stores/appViewStore'
import { useWatchOnPreferencesStore } from '../stores/watchOnPreferencesStore'
import { Sidebar } from './Sidebar'

function renderSidebar(
  client: PlixClient,
  baseUrl = 'http://127.0.0.1:32400',
) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <Sidebar client={client} baseUrl={baseUrl} />
    </QueryClientProvider>,
  )
}

function createFakeClient(overrides: Partial<PlixClient> = {}): PlixClient {
  return {
    listLibraries: vi.fn().mockResolvedValue([]),
    createLibrary: vi.fn(),
    listMovies: vi.fn().mockResolvedValue([]),
    getMovie: vi.fn(),
    listMovieVersions: vi.fn().mockResolvedValue([]),
    listShows: vi.fn().mockResolvedValue([]),
    getShow: vi.fn(),
    listShowEpisodes: vi.fn(),
    listArtists: vi.fn().mockResolvedValue([]),
    listAlbums: vi.fn().mockResolvedValue([]),
    listTracks: vi.fn().mockResolvedValue([]),
    listMemories: vi.fn().mockResolvedValue([]),
    createPlaybackSession: vi.fn(),
    scanLibrary: vi.fn(),
    getLibraryScanStatus: vi.fn(),
    getContinueWatching: vi.fn().mockResolvedValue([]),
    startPairing: vi.fn(),
    checkHealth: vi.fn().mockResolvedValue(true),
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
    listGreekFreeTvChannels: vi.fn().mockResolvedValue([]),
    putOfficialPageProgress: vi.fn(),
    ...overrides,
  }
}

describe('Sidebar', () => {
  afterEach(() => {
    useAppViewStore.setState({ view: 'movies' })
    useWatchOnPreferencesStore.setState({
      prefs: {
        region: 'GR',
        subscribedProviderIds: new Set<number>(),
        showAllServices: false,
      },
    })
    vi.restoreAllMocks()
  })

  it('shows browse and manage navigation with item counts', async () => {
    const client = createFakeClient({
      listMovies: vi.fn().mockResolvedValue(
        Array.from({ length: 3 }, (_, index) => ({
          id: `movie-${index}`,
          title: `Movie ${index}`,
          year: 2020,
          libraryId: 'lib-1',
        })),
      ),
      listShows: vi.fn().mockResolvedValue(
        Array.from({ length: 2 }, (_, index) => ({
          id: `show-${index}`,
          title: `Show ${index}`,
          libraryId: 'lib-tv',
          posterUrl: null,
          seasonCount: 1,
          episodeCount: 8,
        })),
      ),
      listLibraries: vi.fn().mockResolvedValue([
        {
          id: 'lib-1',
          name: 'Films',
          kind: 'movies',
          path: '/movies',
          hidden: false,
        },
        {
          id: 'lib-2',
          name: 'Series',
          kind: 'tv',
          path: '/tv',
          hidden: false,
        },
      ]),
      listMemories: vi.fn().mockResolvedValue(
        Array.from({ length: 4 }, (_, index) => ({
          id: `mem-${index}`,
          libraryId: 'lib-mem',
          path: `/photos/${index}.jpg`,
          mediaKind: 'photo' as const,
        })),
      ),
    })

    renderSidebar(client)

    expect(screen.getByRole('navigation', { name: 'Plix TV' })).toBeTruthy()
    expect(await screen.findByRole('button', { name: 'Movies 3' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'TV Shows 2' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Memories 4' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Libraries 2' })).toBeTruthy()
  })

  it('hides TV Shows browse when every TV library is hidden', async () => {
    const client = createFakeClient({
      listLibraries: vi.fn().mockResolvedValue([
        {
          id: 'lib-films',
          name: 'Films',
          kind: 'movies',
          path: '/movies',
          hidden: false,
        },
        {
          id: 'lib-series',
          name: 'Series',
          kind: 'tv',
          path: '/tv',
          hidden: true,
        },
      ]),
      listShows: vi.fn().mockResolvedValue([]),
    })

    renderSidebar(client)

    expect(await screen.findByRole('button', { name: /^Movies/ })).toBeTruthy()
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /^TV Shows/ })).toBeNull()
    })
  })

  it('keeps TV Shows browse when the libraries query has not resolved', () => {
    const client = createFakeClient({
      listLibraries: vi.fn().mockImplementation(() => new Promise(() => {})),
    })

    renderSidebar(client)

    expect(screen.getByRole('button', { name: /^TV Shows/ })).toBeTruthy()
  })

  it('settings nav item shows the Paper gear icon and keeps name Settings', async () => {
    const client = createFakeClient()
    renderSidebar(client)

    const settings = await screen.findByRole('button', { name: /^Settings/ })
    const gear = within(settings).getByTestId('sidebar-settings-gear')
    expect(gear.getAttribute('data-gear-path') ?? '').toMatch(/^M12\.22/)
  })

  it('switches the active view when a nav item is clicked', async () => {
  const client = createFakeClient()
  renderSidebar(client)

  fireEvent.click(await screen.findByRole('button', { name: /^Settings/ }))
  expect(useAppViewStore.getState().view).toBe('settings')

  fireEvent.click(screen.getByRole('button', { name: /^Libraries/ }))
  expect(useAppViewStore.getState().view).toBe('libraries')
  })

  it('shows checking server while health is pending', () => {
    const client = createFakeClient({
      checkHealth: vi.fn().mockImplementation(() => new Promise(() => {})),
    })

    renderSidebar(client)

    expect(screen.getByText('Checking server · 127.0.0.1:32400')).toBeTruthy()
  })

  it('shows server unavailable when checkHealth resolves false', async () => {
    const client = createFakeClient({
      checkHealth: vi.fn().mockResolvedValue(false),
    })

    renderSidebar(client)

    expect(
      await screen.findByText('Server unavailable · 127.0.0.1:32400'),
    ).toBeTruthy()
  })

  it('shows server unavailable when checkHealth rejects', async () => {
    const client = createFakeClient({
      checkHealth: vi
        .fn()
        .mockRejectedValue(new TypeError('Failed to fetch')),
    })

    renderSidebar(client)

    expect(
      await screen.findByText('Server unavailable · 127.0.0.1:32400'),
    ).toBeTruthy()
  })

  it('hides Greek free TV when watch region is not GR', async () => {
    useWatchOnPreferencesStore.getState().setRegion('DE')
    renderSidebar(createFakeClient())
    await screen.findByRole('button', { name: /Movies/i })
    expect(screen.queryByRole('button', { name: /Greek free TV/i })).toBeNull()
  })

  it('shows server running in the footer when health checks pass', async () => {
    const client = createFakeClient({
      checkHealth: vi.fn().mockResolvedValue(true),
    })

    renderSidebar(client)

    expect(
      await screen.findByText('Server running · 127.0.0.1:32400'),
    ).toBeTruthy()
    await waitFor(() => {
      expect(client.checkHealth).toHaveBeenCalled()
    })
  })
})
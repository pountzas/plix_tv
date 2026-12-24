import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { plixClientGreekFreeTvMocks } from '../api/plixClientTestExtras'
import type { PlixClient, ShowDto } from '../api/types'
import { browseShows, showTitleInitials } from './showBrowse'
import { ShowsView } from './ShowsView'

function baseClient(overrides: Partial<PlixClient> = {}): PlixClient {
  return {
    listLibraries: vi.fn(),
    createLibrary: vi.fn(),
    listMovies: vi.fn(),
    getMovie: vi.fn(),
    listMovieVersions: vi.fn().mockResolvedValue([]),
    listShows: vi.fn().mockResolvedValue([]),
    getShow: vi.fn(),
    listShowEpisodes: vi.fn(),
    listArtists: vi.fn(),
    listAlbums: vi.fn(),
    listTracks: vi.fn(),
    listMemories: vi.fn(),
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

function renderShowsView(client: PlixClient) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <ShowsView client={client} baseUrl="http://127.0.0.1:32400" />
    </QueryClientProvider>,
  )
}

const sampleShows: ShowDto[] = [
  {
    id: 'show-bear',
    title: 'The Bear',
    libraryId: 'lib-tv',
    posterUrl: '/images/show-bear',
    seasonCount: 3,
    episodeCount: 28,
  },
  {
    id: 'show-sev',
    title: 'Severance',
    libraryId: 'lib-tv',
    posterUrl: null,
    seasonCount: 2,
    episodeCount: 18,
  },
  {
    id: 'show-arc',
    title: 'Arcane',
    libraryId: 'lib-tv',
    posterUrl: null,
    seasonCount: 2,
    episodeCount: 9,
  },
]

describe('showBrowse helpers', () => {
  it('showTitleInitials uses the first letters of up to two words', () => {
    expect(showTitleInitials('The Bear')).toBe('TB')
    expect(showTitleInitials('Severance')).toBe('S')
  })

  it('browseShows sorts A–Z and filters by title', () => {
    const ordered = browseShows(sampleShows, '')
    expect(ordered.map((show) => show.title)).toEqual([
      'Arcane',
      'Severance',
      'The Bear',
    ])

    const filtered = browseShows(sampleShows, 'bear')
    expect(filtered.map((show) => show.title)).toEqual(['The Bear'])
  })
})

describe('ShowsView', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('lists shows with season counts sorted A–Z', async () => {
    renderShowsView(
      baseClient({ listShows: vi.fn().mockResolvedValue(sampleShows) }),
    )

    expect(
      await screen.findByRole('heading', { name: 'All shows · 3 · A–Z' }),
    ).toBeTruthy()
    const titles = screen.getAllByRole('button', { name: /Open show/ }).map(
      (button) => button.textContent,
    )
    expect(titles[0]).toContain('Arcane')
    expect(titles[1]).toContain('Severance')
    expect(screen.getAllByText('2 seasons').length).toBe(2)
    expect(screen.getByText('3 seasons')).toBeTruthy()
  })

  it('renders a poster image or an initials tile', async () => {
    renderShowsView(
      baseClient({ listShows: vi.fn().mockResolvedValue(sampleShows) }),
    )

    const poster = await screen.findByRole('img', { name: 'The Bear' })
    expect(poster.getAttribute('src')).toBe(
      'http://127.0.0.1:32400/images/show-bear',
    )
    expect(screen.getByLabelText('Severance poster initials').textContent).toBe(
      'S',
    )
  })

  it('falls back to initials when a poster image fails to load', async () => {
    renderShowsView(
      baseClient({
        listShows: vi.fn().mockResolvedValue([
          {
            id: 'show-bear',
            title: 'The Bear',
            libraryId: 'lib-tv',
            posterUrl: '/images/show-bear',
            seasonCount: 3,
            episodeCount: 28,
          },
        ]),
      }),
    )

    const poster = await screen.findByRole('img', { name: 'The Bear' })
    fireEvent.error(poster)

    expect(screen.queryByRole('img', { name: 'The Bear' })).toBeNull()
    expect(screen.getByLabelText('The Bear poster initials').textContent).toBe(
      'TB',
    )
  })

  it('filters shows with the search field', async () => {
    renderShowsView(
      baseClient({ listShows: vi.fn().mockResolvedValue(sampleShows) }),
    )
    await screen.findByRole('heading', { name: 'All shows · 3 · A–Z' })

    fireEvent.change(screen.getByLabelText('Search shows'), {
      target: { value: 'arc' },
    })

    expect(screen.getAllByRole('button', { name: /Open show/ }).length).toBe(1)
    expect(screen.getByText('Arcane')).toBeTruthy()
    expect(
      screen.getByRole('heading', { name: 'All shows · 3 · A–Z' }),
    ).toBeTruthy()
    expect(screen.getByText('1 matching')).toBeTruthy()
  })

  it('opens show detail when a show is selected', async () => {
    renderShowsView(
      baseClient({
        listShows: vi.fn().mockResolvedValue(sampleShows),
        getShow: vi.fn().mockResolvedValue({
          id: 'show-sev',
          title: 'Severance',
          libraryId: 'lib-tv',
          posterUrl: null,
          seasonCount: 2,
          episodeCount: 18,
          seasons: [{ seasonNumber: 1, episodeCount: 9 }],
          resumeEpisodeId: null,
        }),
        listShowEpisodes: vi.fn().mockResolvedValue([]),
      }),
    )

    fireEvent.click(
      await screen.findByRole('button', { name: 'Open show Severance' }),
    )

    expect(
      await screen.findByRole('heading', { name: 'Severance' }),
    ).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Back to all shows' }))
    expect(
      screen.getByRole('heading', { name: 'All shows · 3 · A–Z' }),
    ).toBeTruthy()
  })

  it('shows only the error message when listShows fails', async () => {
    renderShowsView({
      ...baseClient(),
      listShows: vi.fn().mockRejectedValue(new Error('boom')),
    })

    expect(await screen.findByText('Failed to load shows')).toBeTruthy()
    expect(screen.queryByText('No shows match your search.')).toBeNull()
    expect(
      screen.queryByText('No TV shows yet. Add a TV library and scan it.'),
    ).toBeNull()
  })

  it('shows an empty-library message when there are no shows', async () => {
    renderShowsView({
      ...baseClient(),
      listShows: vi.fn().mockResolvedValue([]),
    })

    expect(
      await screen.findByText(
        'No TV shows yet. Add a TV library and scan it.',
      ),
    ).toBeTruthy()
    expect(screen.queryByText('No shows match your search.')).toBeNull()
  })
})
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { LibraryDto, PlixClient, ScanSummaryDto } from '../api/types'
import { LibrariesView } from './LibrariesView'

const sampleLibraries: LibraryDto[] = [
  {
    id: 'lib-films',
    name: 'Films',
    kind: 'movies',
    path: 'D:\\Media\\Movies',
    hidden: false,
  },
  {
    id: 'lib-series',
    name: 'Series',
    kind: 'tv',
    path: 'D:\\Media\\TV',
    hidden: true,
  },
]

function baseClient(overrides: Partial<PlixClient> = {}): PlixClient {
  return {
    listLibraries: vi.fn().mockResolvedValue(sampleLibraries),
    createLibrary: vi.fn().mockResolvedValue(sampleLibraries[0]),
    listMovies: vi.fn(),
    getMovie: vi.fn(),
    listMovieVersions: vi.fn().mockResolvedValue([]),
    listShows: vi.fn(),
    getShow: vi.fn(),
    listShowEpisodes: vi.fn(),
    listArtists: vi.fn(),
    listAlbums: vi.fn(),
    listTracks: vi.fn(),
    listMemories: vi.fn().mockResolvedValue([]),
    createPlaybackSession: vi.fn(),
    scanLibrary: vi.fn().mockResolvedValue({
      filesSeen: 132,
      moviesUpserted: 128,
      episodesUpserted: 0,
      tracksUpserted: 0,
    }),
    getLibraryScanStatus: vi.fn().mockResolvedValue({
      state: 'idle',
      filesSeen: 0,
      filesTotal: 0,
    }),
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
    ...overrides,
  }
}

function renderLibrariesView(
  client: PlixClient,
  pickFolder = vi.fn().mockResolvedValue('E:\\Picked'),
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <LibrariesView client={client} pickFolder={pickFolder} />
    </QueryClientProvider>,
  )
}

describe('LibrariesView', () => {
  it('shows library cards with kind and path', async () => {
    renderLibrariesView(baseClient())

    expect(
      await screen.findByRole('listitem', {
        name: 'Films, Movies, D:\\Media\\Movies',
      }),
    ).toBeInTheDocument()
  })

  it('fills the path when Browse chooses a folder', async () => {
    const pickFolder = vi.fn().mockResolvedValue('E:\\Picked')
    renderLibrariesView(baseClient(), pickFolder)

    fireEvent.click(screen.getByRole('button', { name: 'Browse…' }))

    await waitFor(() => {
      expect(pickFolder).toHaveBeenCalled()
    })
    expect(screen.getByLabelText('Path')).toHaveValue('E:\\Picked')
  })

  it('polls scan status and shows seen/total while scan runs', async () => {
    const summary: ScanSummaryDto = {
      filesSeen: 132,
      moviesUpserted: 128,
      episodesUpserted: 0,
      tracksUpserted: 0,
    }
    let resolveScan!: (value: ScanSummaryDto) => void
    const scanLibrary = vi.fn(
      () =>
        new Promise<ScanSummaryDto>((resolve) => {
          resolveScan = resolve
        }),
    )
    const getLibraryScanStatus = vi.fn().mockResolvedValue({
      state: 'scanning',
      filesSeen: 7,
      filesTotal: 20,
    })
    const client = baseClient({ scanLibrary, getLibraryScanStatus })
    renderLibrariesView(client)

    await screen.findByText('Films')
    fireEvent.click(screen.getByRole('button', { name: 'Scan Films' }))

    await waitFor(() => {
      expect(getLibraryScanStatus).toHaveBeenCalledWith('lib-films')
    })
    expect(
      await screen.findByText('Scanning: 7 / 20 files'),
    ).toBeInTheDocument()

    resolveScan(summary)
    expect(await screen.findByRole('status')).toHaveTextContent('Films scanned')
  })

  it('offers Memories in the Kind control beside Music', () => {
    renderLibrariesView(baseClient())

    const kind = screen.getByLabelText('Kind')
    expect(kind).toHaveValue('movies')
    const options = within(kind).getAllByRole('option').map(
      (option) => option.textContent,
    )
    expect(options).toEqual([
      'Movies',
      'TV shows',
      'Music',
      'Memories',
      'Greek free TV',
    ])
  })

  it('creates a Greek free TV library without a folder path', async () => {
    const createLibrary = vi.fn().mockResolvedValue({
      id: 'lib-gftv',
      name: 'Greek free TV',
      kind: 'greekFreeTv',
      path: '',
      hidden: false,
      enabledChannels: ['mega', 'open'],
    })
    const client = baseClient({ createLibrary })
    renderLibrariesView(client)

    fireEvent.change(screen.getByLabelText('Kind'), {
      target: { value: 'greekFreeTv' },
    })
    fireEvent.change(screen.getByLabelText('Name'), {
      target: { value: 'Greek free TV' },
    })
    expect(screen.queryByLabelText('Path')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Add library' }))

    await waitFor(() => {
      expect(createLibrary).toHaveBeenCalledWith({
        name: 'Greek free TV',
        kind: 'greekFreeTv',
        enabledChannels: [
          'mega',
          'open',
          'alpha',
          'star',
          'skai',
          'ant1',
          'ertflix',
        ],
      })
    })
  })

  it('shows Greek free TV cards with channel badges and refresh', async () => {
    const libraries = [
      {
        id: 'lib-gftv',
        name: 'Greek free TV',
        kind: 'greekFreeTv' as const,
        path: '',
        hidden: false,
        enabledChannels: ['mega', 'ertflix'],
      },
    ]
    const client = baseClient({
      listLibraries: vi.fn().mockResolvedValue(libraries),
    })
    renderLibrariesView(client)

    expect(
      await screen.findByRole('listitem', {
        name: 'Greek free TV, Greek free TV, Mega, ERTFLIX',
      }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Refresh Greek free TV' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Edit channels' }),
    ).toBeInTheDocument()
  })

  it('shows hidden libraries dimmed with Hidden from browse', async () => {
    renderLibrariesView(baseClient())

    const seriesCard = await screen.findByRole('listitem', {
      name: /Series, TV shows/,
    })
    expect(seriesCard).toHaveClass('library-card--hidden')
    expect(within(seriesCard).getByText('Hidden from browse')).toBeInTheDocument()
  })

  it('toggles visibility from the eye control and refreshes browse queries', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    })
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries')
    const patchLibrary = vi.fn().mockResolvedValue({
      ...sampleLibraries[0],
      hidden: true,
    })
    const client = baseClient({ patchLibrary })
    render(
      <QueryClientProvider client={queryClient}>
        <LibrariesView client={client} />
      </QueryClientProvider>,
    )

    await screen.findByText('Films')
    fireEvent.click(
      screen.getByRole('button', { name: 'Hide Films from browse' }),
    )

    await waitFor(() => {
      expect(patchLibrary).toHaveBeenCalledWith('lib-films', { hidden: true })
    })
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['libraries'] })
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['movies'] })
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['shows'] })
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['tracks'] })
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['memories'] })
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ['continue-watching'],
    })
  })

  it('unhides a hidden library from the eye control', async () => {
    const patchLibrary = vi.fn().mockResolvedValue({
      ...sampleLibraries[1],
      hidden: false,
    })
    const client = baseClient({ patchLibrary })
    renderLibrariesView(client)

    await screen.findByText('Series')
    fireEvent.click(
      screen.getByRole('button', { name: 'Show Series in browse' }),
    )

    await waitFor(() => {
      expect(patchLibrary).toHaveBeenCalledWith('lib-series', { hidden: false })
    })
  })

  it('shows an alert when patchLibrary fails', async () => {
    const patchLibrary = vi
      .fn()
      .mockRejectedValue(new Error('patchLibrary failed: 500'))
    const client = baseClient({ patchLibrary })
    renderLibrariesView(client)

    await screen.findByText('Films')
    fireEvent.click(
      screen.getByRole('button', { name: 'Hide Films from browse' }),
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not update library visibility',
    )
  })

  it('shows a toast and last-scan summary after scan', async () => {
    const client = baseClient()
    renderLibrariesView(client)

    await screen.findByText('Films')
    fireEvent.click(screen.getByRole('button', { name: 'Scan Films' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Films scanned')
    expect(
      screen.getByText('Last scan: 132 files seen · 128 movies · 0 episodes'),
    ).toBeInTheDocument()
    expect(client.scanLibrary).toHaveBeenCalledWith('lib-films')
  })
})
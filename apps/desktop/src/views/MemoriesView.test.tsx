import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { plixClientGreekFreeTvMocks } from '../api/plixClientTestExtras'
import type { MemoryItemDto, PlixClient } from '../api/types'
import { memoryItemStreamPath } from './memoriesBrowse'
import { MemoriesView } from './MemoriesView'

const memoriesSample: MemoryItemDto[] = [
  {
    id: 'memory:lib-mem:/pics/a.jpg',
    libraryId: 'lib-mem',
    path: '/pics/a.jpg',
    mediaKind: 'photo',
    takenAt: '2024-06-01T10:00:00Z',
  },
  {
    id: 'memory:lib-mem:/pics/b.mp4',
    libraryId: 'lib-mem',
    path: '/pics/b.mp4',
    mediaKind: 'video',
    takenAt: '2024-06-02T10:00:00Z',
  },
]

function createClient(
  overrides: Partial<PlixClient> = {},
): PlixClient {
  return {
    listLibraries: vi.fn(),
    createLibrary: vi.fn(),
    listMovies: vi.fn(),
    getMovie: vi.fn(),
    listMovieVersions: vi.fn().mockResolvedValue([]),
    listShows: vi.fn(),
    getShow: vi.fn(),
    listShowEpisodes: vi.fn(),
    listArtists: vi.fn(),
    listAlbums: vi.fn(),
    listTracks: vi.fn(),
    listMemories: vi.fn().mockResolvedValue(memoriesSample),
    createPlaybackSession: vi.fn().mockResolvedValue({
      mode: 'direct_play',
      url: memoryItemStreamPath('memory:lib-mem:/pics/b.mp4'),
      reason: null,
    }),
    scanLibrary: vi.fn(),
    getLibraryScanStatus: vi.fn(),
    getContinueWatching: vi.fn(),
    startPairing: vi.fn(),
    checkHealth: vi.fn(),
    listDevices: vi.fn(),
    patchDeviceAdmin: vi.fn(),
    patchDeviceParentalLimit: vi.fn(),
    deleteDevice: vi.fn(),
    getServerInfo: vi.fn(),
    getMovieWatchProviders: vi.fn(),
    getShowWatchProviders: vi.fn(),
    patchLibrary: vi.fn(),
    updateGreekFreeTvLibrary: vi.fn(),
    deleteLibrary: vi.fn(),
    ...plixClientGreekFreeTvMocks(),
    ...overrides,
  }
}

function renderMemoriesView(
  client: PlixClient,
  onPlay = vi.fn(),
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoriesView
        client={client}
        baseUrl="http://127.0.0.1:32400"
        onPlay={onPlay}
      />
    </QueryClientProvider>,
  )
}

describe('MemoriesView', () => {
  it('shows month groups and media filters', async () => {
    renderMemoriesView(createClient())

    expect(await screen.findByRole('heading', { name: 'Memories' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'All' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Photos' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Videos' })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'June 2024' })).toBeInTheDocument()
  })

  it('filters the grid to photos only', async () => {
    renderMemoriesView(createClient())

    await screen.findByRole('heading', { name: 'June 2024' })
    fireEvent.click(screen.getByRole('tab', { name: 'Photos' }))

    const june = screen.getByRole('region', { name: 'June 2024' })
    expect(within(june).getByRole('button', { name: /Photo a\.jpg/i })).toBeInTheDocument()
    expect(
      within(june).queryByRole('button', { name: /Video b\.mp4/i }),
    ).not.toBeInTheDocument()
  })

  it('renders video tiles with a metadata preview element', async () => {
    renderMemoriesView(createClient())

    await screen.findByRole('heading', { name: 'June 2024' })
    const tile = screen.getByRole('button', { name: /Video b\.mp4/i })
    const preview = within(tile).getByLabelText('Video b.mp4 preview')
    expect(preview).toHaveAttribute(
      'src',
      `http://127.0.0.1:32400${memoryItemStreamPath('memory:lib-mem:/pics/b.mp4')}`,
    )
    expect(preview).toHaveAttribute('preload', 'metadata')
  })

  it('opens a photo in a lightbox without starting mpv playback', async () => {
    const createPlaybackSession = vi.fn()
    const onPlay = vi.fn()
    renderMemoriesView(createClient({ createPlaybackSession }), onPlay)

    await screen.findByRole('heading', { name: 'June 2024' })
    fireEvent.click(screen.getByRole('button', { name: /Photo a\.jpg/i }))

    const dialog = await screen.findByRole('dialog', { name: 'Photo preview' })
    expect(dialog).toHaveAttribute(
      'open',
    )
    expect(createPlaybackSession).not.toHaveBeenCalled()
    expect(onPlay).not.toHaveBeenCalled()
  })

  it('plays videos through the desktop player path', async () => {
    const streamPath = memoryItemStreamPath('memory:lib-mem:/pics/b.mp4')
    const createPlaybackSession = vi.fn().mockResolvedValue({
      mode: 'direct_play',
      url: streamPath,
      reason: null,
    })
    const onPlay = vi.fn()
    renderMemoriesView(createClient({ createPlaybackSession }), onPlay)

    await screen.findByRole('heading', { name: 'June 2024' })
    fireEvent.click(screen.getByRole('button', { name: /Video b\.mp4/i }))

    await waitFor(() => {
      expect(createPlaybackSession).toHaveBeenCalledWith({
        mediaId: 'memory:lib-mem:/pics/b.mp4',
        mediaKind: 'movie',
      })
    })
    expect(onPlay).toHaveBeenCalledTimes(1)
    expect(onPlay.mock.calls[0]?.[0]).toBe(
      `http://127.0.0.1:32400${streamPath}`,
    )
  })

  it('shows an error when memories fail to load', async () => {
    renderMemoriesView(
      createClient({
        listMemories: vi.fn().mockRejectedValue(new Error('network')),
      }),
    )

    expect(
      await screen.findByText('Failed to load memories'),
    ).toHaveAttribute('role', 'alert')
  })
})
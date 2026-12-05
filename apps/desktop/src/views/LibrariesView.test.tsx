import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { LibraryDto, PlixClient } from '../api/types'
import { LibrariesView } from './LibrariesView'

const sampleLibraries: LibraryDto[] = [
  {
    id: 'lib-films',
    name: 'Films',
    kind: 'movies',
    path: 'D:\\Media\\Movies',
  },
]

function baseClient(overrides: Partial<PlixClient> = {}): PlixClient {
  return {
    listLibraries: vi.fn().mockResolvedValue(sampleLibraries),
    createLibrary: vi.fn().mockResolvedValue(sampleLibraries[0]),
    listMovies: vi.fn(),
    listShows: vi.fn(),
    getShow: vi.fn(),
    listShowEpisodes: vi.fn(),
    listArtists: vi.fn(),
    listAlbums: vi.fn(),
    listTracks: vi.fn(),
    createPlaybackSession: vi.fn(),
    scanLibrary: vi.fn().mockResolvedValue({
      filesSeen: 132,
      moviesUpserted: 128,
      episodesUpserted: 0,
      tracksUpserted: 0,
    }),
    getContinueWatching: vi.fn(),
    startPairing: vi.fn(),
    checkHealth: vi.fn(),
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

    const card = await screen.findByRole('listitem', {
      name: /Films.*Movies.*D:\\Media\\Movies/s,
    })
    expect(card).toBeInTheDocument()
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
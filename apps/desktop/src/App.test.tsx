import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { LibraryDto, PlixClient } from './api/types'
import { App } from './App'
import { usePlayerChromeStore } from './stores/playerChromeStore'

function renderApp(
  client: PlixClient,
  onPlay?: (streamUrl: string) => void,
) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <App
        client={client}
        onPlay={onPlay}
        baseUrl="http://127.0.0.1:32400"
      />
    </QueryClientProvider>,
  )
}

function createFakeClient(overrides: Partial<PlixClient> = {}): PlixClient {
  return {
    listLibraries: vi.fn().mockResolvedValue([]),
    createLibrary: vi.fn(),
    listMovies: vi.fn().mockResolvedValue([]),
    createPlaybackSession: vi.fn(),
    scanLibrary: vi.fn(),
    startPairing: vi.fn(),
    ...overrides,
  }
}

describe('browse and play UI', () => {
  afterEach(() => {
    usePlayerChromeStore.setState({ streamUrl: null })
    vi.restoreAllMocks()
  })

  it('lists movies', async () => {
    const client = createFakeClient({
      listMovies: vi.fn().mockResolvedValue([
        {
          id: 'movie-heat',
          title: 'Heat',
          year: 1995,
          libraryId: 'lib-1',
        },
      ]),
    })

    renderApp(client)

    expect(await screen.findByText('Heat')).toBeTruthy()
  })

  it('adds a library', async () => {
    const libraries: LibraryDto[] = []
    const client = createFakeClient({
      listLibraries: vi.fn().mockImplementation(async () => [...libraries]),
      createLibrary: vi.fn().mockImplementation(async (input) => {
        const library: LibraryDto = {
          id: 'lib-1',
          name: input.name,
          kind: input.kind,
          path: input.path,
        }
        libraries.push(library)
        return library
      }),
    })

    renderApp(client)

    fireEvent.change(screen.getByLabelText('Name'), {
      target: { value: 'Films' },
    })
    fireEvent.change(screen.getByLabelText('Path'), {
      target: { value: 'C:/Movies' },
    })
    fireEvent.change(screen.getByLabelText('Kind'), {
      target: { value: 'movies' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Add library' }))

    expect(await screen.findByText('Films')).toBeTruthy()
    expect(screen.getByText('C:/Movies')).toBeTruthy()
  })

  it('scan library triggers scan API and refreshes movies', async () => {
    const scanLibrary = vi.fn().mockResolvedValue({
      filesSeen: 1,
      moviesUpserted: 1,
      episodesUpserted: 0,
    })
    const client = createFakeClient({
      listLibraries: vi.fn().mockResolvedValue([
        {
          id: 'lib-1',
          name: 'Films',
          kind: 'movies',
          path: 'C:/Movies',
        },
      ]),
      scanLibrary,
    })

    renderApp(client)

    fireEvent.click(await screen.findByRole('button', { name: 'Scan Films' }))
    await waitFor(() => {
      expect(scanLibrary).toHaveBeenCalledWith('lib-1')
    })
  })

  it('play invokes a callback with stream URL', async () => {
    const onPlay = vi.fn()
    const client = createFakeClient({
      listMovies: vi.fn().mockResolvedValue([
        {
          id: 'movie-heat',
          title: 'Heat',
          year: 1995,
          libraryId: 'lib-1',
        },
      ]),
      createPlaybackSession: vi.fn().mockResolvedValue({
        mode: 'direct_play',
        url: '/stream/abc',
        reason: null,
      }),
    })

    renderApp(client, onPlay)

    fireEvent.click(await screen.findByRole('button', { name: 'Play Heat' }))

    await waitFor(() => {
      expect(onPlay).toHaveBeenCalledWith(
        'http://127.0.0.1:32400/stream/abc',
      )
    })
  })

  it('settings_shows_pairing_pin_after_show_pin', async () => {
    const startPairing = vi.fn().mockResolvedValue({
      pin: '123456',
      expiresAt: '2026-10-05T12:00:00Z',
    })
    const client = createFakeClient({ startPairing })

    renderApp(client)

    const lanToggle = screen.getByLabelText('LAN access')
    expect(lanToggle).toBeTruthy()
    fireEvent.click(lanToggle)
    fireEvent.click(screen.getByRole('button', { name: 'Show PIN' }))

    expect(await screen.findByText('123456')).toBeTruthy()
    expect(startPairing).toHaveBeenCalledTimes(1)
  })

  it('lan_toggle_invokes_set_lan_enabled', async () => {
    const onLanEnabledChange = vi.fn().mockResolvedValue(undefined)
    const client = createFakeClient()
    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    })
    render(
      <QueryClientProvider client={queryClient}>
        <App
          client={client}
          baseUrl="http://127.0.0.1:32400"
          onLanEnabledChange={onLanEnabledChange}
        />
      </QueryClientProvider>,
    )

    fireEvent.click(screen.getByLabelText('LAN access'))

    await waitFor(() => {
      expect(onLanEnabledChange).toHaveBeenCalledWith(true)
    })
  })
})

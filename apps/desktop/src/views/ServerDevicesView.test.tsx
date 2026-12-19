import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ComponentProps } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PlixClient } from '../api/types'
import { ServerDevicesView } from './ServerDevicesView'

function renderView(
  client: PlixClient,
  props: Partial<ComponentProps<typeof ServerDevicesView>> = {},
) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <ServerDevicesView
        client={client}
        baseUrl="http://127.0.0.1:32400"
        lanEnabled={false}
        onLanEnabledChange={vi.fn()}
        nowMs={Date.parse('2026-10-05T12:00:30Z')}
        {...props}
      />
    </QueryClientProvider>,
  )
}

function createClient(overrides: Partial<PlixClient> = {}): PlixClient {
  return {
    listLibraries: vi.fn(),
    createLibrary: vi.fn(),
    listMovies: vi.fn(),
    getMovie: vi.fn(),
    listShows: vi.fn(),
    getShow: vi.fn(),
    listShowEpisodes: vi.fn(),
    listArtists: vi.fn(),
    listAlbums: vi.fn(),
    listTracks: vi.fn(),
    listMemories: vi.fn(),
    createPlaybackSession: vi.fn(),
    scanLibrary: vi.fn(),
    getLibraryScanStatus: vi.fn(),
    getContinueWatching: vi.fn(),
    startPairing: vi.fn(),
    checkHealth: vi.fn().mockResolvedValue(true),
    listDevices: vi.fn().mockResolvedValue([]),
    deleteDevice: vi.fn(),
    getServerInfo: vi.fn().mockResolvedValue({
      name: 'NIKOS-PC',
      version: '0.4.0',
      apiVersion: '0.3.0-slice3',
    }),
    getMovieWatchProviders: vi
      .fn()
      .mockResolvedValue({ region: 'GR', providers: [] }),
    getShowWatchProviders: vi
      .fn()
      .mockResolvedValue({ region: 'GR', providers: [] }),
    patchLibrary: vi.fn(),
    ...overrides,
  }
}

describe('ServerDevicesView', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('shows_server_summary_and_health', async () => {
    const client = createClient()
    renderView(client, { lanEnabled: true, lanAddress: 'http://192.168.1.5:32400' })

    expect(
      await screen.findByText('NIKOS-PC · v0.4.0 · SQLite · Running'),
    ).toBeTruthy()
    expect(screen.getByText('GET /health · ok')).toBeTruthy()
    expect(screen.getByText('http://192.168.1.5:32400')).toBeTruthy()
  })

  it('shows_pin_digits_after_show_pin', async () => {
    const startPairing = vi.fn().mockResolvedValue({
      pin: '123456',
      expiresAt: '2026-10-05T12:05:00Z',
    })
    const client = createClient({ startPairing })

    renderView(client, { lanEnabled: true })

    fireEvent.click(screen.getByRole('button', { name: 'Show PIN' }))

    expect(await screen.findByLabelText('Pairing PIN')).toBeTruthy()
    expect(screen.getByText('1')).toBeTruthy()
    expect(screen.getByText('6')).toBeTruthy()
    expect(startPairing).toHaveBeenCalledTimes(1)
  })

  it('remove_device_after_confirmation', async () => {
    const deleteDevice = vi.fn().mockResolvedValue(undefined)
    const client = createClient({
      listDevices: vi.fn().mockResolvedValue([
        {
          id: 'dev-1',
          name: 'Pixel 8',
          kind: 'phone',
          lastSeenAt: Date.parse('2026-10-05T12:00:00Z'),
        },
      ]),
      deleteDevice,
    })

    renderView(client)

    expect(await screen.findByText('Pixel 8')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm remove' }))

    await waitFor(() => {
      expect(deleteDevice).toHaveBeenCalledWith('dev-1')
    })
  })
})
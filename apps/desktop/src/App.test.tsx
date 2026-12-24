import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { LibraryDto, PlixClient } from './api/types'
import { App } from './App'
import { useAppViewStore } from './stores/appViewStore'
import { useWatchOnPreferencesStore } from './stores/watchOnPreferencesStore'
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
    updateGreekFreeTvLibrary: vi.fn(),
    deleteLibrary: vi.fn(),
    listGreekFreeTvChannels: vi.fn().mockResolvedValue([]),
    putOfficialPageProgress: vi.fn(),
    ...overrides,
  }
}

async function openSidebarView(name: RegExp | string) {
  fireEvent.click(await screen.findByRole('button', { name }))
}

describe('browse and play UI', () => {
  afterEach(() => {
    useAppViewStore.setState({ view: 'movies' })
    useWatchOnPreferencesStore.setState({
      prefs: {
        region: 'GR',
        subscribedProviderIds: new Set<number>(),
        showAllServices: false,
      },
    })
    usePlayerChromeStore.setState({
      streamUrl: null,
      playbackStartMs: null,
      playbackContext: null,
    })
    vi.restoreAllMocks()
  })

  it('does not mount Greek free TV when watch region is not GR', async () => {
    useWatchOnPreferencesStore.getState().setRegion('DE')
    useAppViewStore.setState({ view: 'greek-free-tv' })
    const client = createFakeClient({
      listGreekFreeTvChannels: vi.fn().mockResolvedValue([
        {
          id: 'gftv:demo',
          libraryId: 'lib-gftv',
          channelId: 'ertflix',
          title: 'Should not render',
          officialPageUrl: 'https://www.ertflix.gr/en/vod/x',
          watched: false,
        },
      ]),
    })
    renderApp(client)
    await screen.findByRole('button', { name: /Movies/i })
    expect(screen.queryByText('Should not render')).toBeNull()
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
          hidden: false,
        }
        libraries.push(library)
        return library
      }),
    })

    renderApp(client)

    await openSidebarView(/^Libraries/)

    fireEvent.change(screen.getByLabelText('Name'), {
      target: { value: 'Films' },
    })
    fireEvent.change(screen.getByLabelText('Path'), {
      target: { value: '/movies' },
    })
    fireEvent.change(screen.getByLabelText('Kind'), {
      target: { value: 'movies' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Add library' }))

    expect(await screen.findByText('Films')).toBeTruthy()
    expect(screen.getByText('/movies')).toBeTruthy()
  })

  it('adds a music library', async () => {
    const createLibrary = vi.fn().mockResolvedValue({
      id: 'lib-music',
      name: 'Songs',
      kind: 'music',
      path: '/music',
      hidden: false,
    })
    const client = createFakeClient({
      listLibraries: vi.fn().mockResolvedValue([]),
      createLibrary,
    })

    renderApp(client)

    await openSidebarView(/^Libraries/)

    fireEvent.change(screen.getByLabelText('Name'), {
      target: { value: 'Songs' },
    })
    fireEvent.change(screen.getByLabelText('Path'), {
      target: { value: '/music' },
    })
    fireEvent.change(screen.getByLabelText('Kind'), {
      target: { value: 'music' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Add library' }))

    await waitFor(() => {
      expect(createLibrary).toHaveBeenCalledWith({
        name: 'Songs',
        kind: 'music',
        path: '/music',
      })
    })
  })

  it('shows a poster when posterUrl is set and omits the image when it is null', async () => {
    const client = createFakeClient({
      listMovies: vi.fn().mockResolvedValue([
        {
          id: 'movie-heat',
          title: 'Heat',
          year: 1995,
          libraryId: 'lib-1',
          posterUrl: '/images/movie-heat',
        },
        {
          id: 'movie-plain',
          title: 'Plain',
          year: null,
          libraryId: 'lib-1',
          posterUrl: null,
        },
      ]),
    })

    renderApp(client)

    const poster = await screen.findByRole('img', { name: 'Heat' })
    expect(poster.getAttribute('src')).toBe(
      'http://127.0.0.1:32400/images/movie-heat',
    )
    expect(screen.queryByRole('img', { name: 'Plain' })).toBeNull()
  })

  it('lists track titles and plays a track through the stream url', async () => {
    const createPlaybackSession = vi.fn().mockResolvedValue({
      mode: 'direct_play',
      url: '/stream/track-1',
      reason: null,
    })
    const client = createFakeClient({
      listTracks: vi.fn().mockResolvedValue([
        {
          id: 'track-1',
          libraryId: 'lib-music',
          artistId: 'artist-1',
          albumId: 'album-1',
          title: 'So What',
          trackNumber: 1,
          path: '/music/so-what.mp3',
        },
      ]),
      createPlaybackSession,
    })

    renderApp(client)

    fireEvent.click(await screen.findByRole('button', { name: 'Play So What' }))

    await waitFor(() => {
      expect(createPlaybackSession).toHaveBeenCalledWith({
        mediaId: 'track-1',
        mediaKind: 'movie',
      })
      expect(usePlayerChromeStore.getState().streamUrl).toBe(
        'http://127.0.0.1:32400/stream/track-1',
      )
      expect(screen.getByTestId('embedded-video-surface')).toBeTruthy()
    })
  })

  it('resumes continue watching from the movies view', async () => {
    const createPlaybackSession = vi.fn().mockResolvedValue({
      mode: 'transcode',
      url: '/transcode/sess/master.m3u8',
      reason: null,
    })
    const client = createFakeClient({
      listMovies: vi.fn().mockResolvedValue([
        {
          id: 'movie-heat',
          title: 'Heat',
          year: 1995,
          libraryId: 'lib-1',
        },
      ]),
      getContinueWatching: vi.fn().mockResolvedValue([
        {
          mediaId: 'movie-heat',
          mediaKind: 'movie',
          title: 'Heat',
          positionMs: 120_000,
          durationMs: 10_000_000,
          posterUrl: null,
        },
      ]),
      createPlaybackSession,
    })

    renderApp(client)

    fireEvent.click(await screen.findByRole('button', { name: 'Resume Heat' }))

    await waitFor(() => {
      expect(usePlayerChromeStore.getState().streamUrl).toBe(
        'http://127.0.0.1:32400/transcode/sess/master.m3u8',
      )
      expect(usePlayerChromeStore.getState().playbackStartMs).toBe(120_000)
    })
  })

  it('scan library triggers scan API and refreshes movies', async () => {
    const scanLibrary = vi.fn().mockResolvedValue({
      filesSeen: 1,
      moviesUpserted: 1,
      episodesUpserted: 0,
    })
    const listMovies = vi.fn().mockResolvedValue([])
    const client = createFakeClient({
      listMovies,
      listLibraries: vi.fn().mockResolvedValue([
        {
          id: 'lib-1',
          name: 'Films',
          kind: 'movies',
          path: '/movies',
          hidden: false,
        },
      ]),
      scanLibrary,
    })

    renderApp(client)

    await openSidebarView(/^Libraries/)

    fireEvent.click(await screen.findByRole('button', { name: 'Scan Films' }))
    await waitFor(() => {
      expect(scanLibrary).toHaveBeenCalledWith('lib-1')
      expect(listMovies.mock.calls.length).toBeGreaterThanOrEqual(2)
    })
  })

  it('opens movie detail instead of playing directly from the grid', async () => {
    const onPlay = vi.fn()
    const createPlaybackSession = vi.fn()
    const client = createFakeClient({
      listLibraries: vi.fn().mockResolvedValue([
        {
          id: 'lib-1',
          name: 'Films',
          kind: 'movies',
          path: 'C:\\Media\\Movies',
          hidden: false,
        },
      ]),
      listMovies: vi.fn().mockResolvedValue([
        {
          id: 'movie-heat',
          title: 'Heat',
          year: 1995,
          libraryId: 'lib-1',
        },
      ]),
      getMovie: vi.fn().mockResolvedValue({
        id: 'movie-heat',
        title: 'Heat',
        year: 1995,
        libraryId: 'lib-1',
        fileName: 'Heat (1995).mkv',
        path: String.raw`C:\Media\Movies\Heat (1995).mkv`,
        durationMs: 10_200_000,
        video: { codec: 'h264', width: 1920, height: 1080 },
        audioTracks: [],
        subtitleTracks: [],
        progressMs: 0,
        watched: false,
      }),
      createPlaybackSession,
    })

    renderApp(client, onPlay)

    fireEvent.click(
      await screen.findByRole('button', { name: 'Open movie Heat' }),
    )

    expect(await screen.findByRole('heading', { name: 'Heat' })).toBeTruthy()
    expect(createPlaybackSession).not.toHaveBeenCalled()
    expect(onPlay).not.toHaveBeenCalled()
  })

  it('server_devices_shows_pairing_pin_after_show_pin', async () => {
    const startPairing = vi.fn().mockResolvedValue({
      pin: '123456',
      expiresAt: '2026-10-05T12:00:00Z',
    })
    const client = createFakeClient({ startPairing })

    render(
      <QueryClientProvider
        client={
          new QueryClient({
            defaultOptions: {
              queries: { retry: false },
              mutations: { retry: false },
            },
          })
        }
      >
        <App
          client={client}
          baseUrl="http://127.0.0.1:32400"
          resolveLanAddress={async () => 'http://192.168.1.5:32400'}
        />
      </QueryClientProvider>,
    )

    await openSidebarView(/Server & devices/)

    const lanToggle = screen.getByLabelText('Allow devices on my network')
    fireEvent.click(lanToggle)
    fireEvent.click(screen.getByRole('button', { name: 'Show PIN' }))

    expect(await screen.findByLabelText('Pairing PIN')).toBeTruthy()
    expect(startPairing).toHaveBeenCalledTimes(1)
  })

  it('shows_sidecar_failed_banner_with_retry', async () => {
    const onRetrySidecarStartup = vi.fn().mockResolvedValue(undefined)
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
          resolveSidecarStartup={async () => ({
            phase: 'failed',
            detail: 'spawn timed out',
          })}
          onRetrySidecarStartup={onRetrySidecarStartup}
        />
      </QueryClientProvider>,
    )

    expect(
      await screen.findByRole('alert', { name: '' }),
    ).toBeTruthy()
    expect(screen.getByText(/Media server failed to start/)).toBeTruthy()
    expect(screen.getByText(/spawn timed out/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await waitFor(() => {
      expect(onRetrySidecarStartup).toHaveBeenCalledTimes(1)
    })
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
          resolveLanAddress={async () => null}
        />
      </QueryClientProvider>,
    )

    await openSidebarView(/Server & devices/)
    fireEvent.click(screen.getByLabelText('Allow devices on my network'))

    await waitFor(() => {
      expect(onLanEnabledChange).toHaveBeenCalledWith(true)
    })
  })

  it('disables_lan_toggle_while_sidecar_is_starting', async () => {
    const client = createFakeClient()
    render(
      <QueryClientProvider
        client={
          new QueryClient({
            defaultOptions: {
              queries: { retry: false },
              mutations: { retry: false },
            },
          })
        }
      >
        <App
          client={client}
          baseUrl="http://127.0.0.1:32400"
          resolveSidecarStartup={async () => ({ phase: 'starting' })}
        />
      </QueryClientProvider>,
    )

    await openSidebarView(/Server & devices/)
    expect(screen.getByLabelText('Allow devices on my network')).toBeDisabled()
  })

  it('shows_lan_change_error_when_toggle_is_rejected_with_string', async () => {
    const onLanEnabledChange = vi
      .fn()
      .mockRejectedValue('cannot save LAN preference')
    const resolveLanEnabled = vi.fn().mockResolvedValue(false)
    const client = createFakeClient()
    render(
      <QueryClientProvider
        client={
          new QueryClient({
            defaultOptions: {
              queries: { retry: false },
              mutations: { retry: false },
            },
          })
        }
      >
        <App
          client={client}
          baseUrl="http://127.0.0.1:32400"
          onLanEnabledChange={onLanEnabledChange}
          resolveLanEnabled={resolveLanEnabled}
          resolveSidecarStartup={async () => ({ phase: 'ready_managed' })}
        />
      </QueryClientProvider>,
    )

    await openSidebarView(/Server & devices/)
    fireEvent.click(screen.getByLabelText('Allow devices on my network'))

    expect(
      await screen.findByRole('alert', { name: '' }),
    ).toHaveTextContent('cannot save LAN preference')
  })

  it('shows_lan_toggle_error_when_change_is_rejected', async () => {
    const onLanEnabledChange = vi
      .fn()
      .mockRejectedValue('cannot save LAN preference')
    const client = createFakeClient()
    render(
      <QueryClientProvider
        client={
          new QueryClient({
            defaultOptions: {
              queries: { retry: false },
              mutations: { retry: false },
            },
          })
        }
      >
        <App
          client={client}
          baseUrl="http://127.0.0.1:32400"
          onLanEnabledChange={onLanEnabledChange}
          resolveSidecarStartup={async () => ({ phase: 'ready_managed' })}
        />
      </QueryClientProvider>,
    )

    await openSidebarView(/Server & devices/)
    const lanToggle = screen.getByLabelText('Allow devices on my network')
    fireEvent.click(lanToggle)

    expect(
      await screen.findByRole('alert', { name: '' }),
    ).toHaveTextContent('cannot save LAN preference')
    await waitFor(() => {
      expect(lanToggle).not.toBeChecked()
    })
  })

  it('re_enables_lan_toggle_when_change_callback_throws_synchronously', async () => {
    const onLanEnabledChange = vi.fn(() => {
      throw new Error('sync boom')
    })
    const client = createFakeClient()
    render(
      <QueryClientProvider
        client={
          new QueryClient({
            defaultOptions: {
              queries: { retry: false },
              mutations: { retry: false },
            },
          })
        }
      >
        <App
          client={client}
          baseUrl="http://127.0.0.1:32400"
          onLanEnabledChange={onLanEnabledChange}
          resolveSidecarStartup={async () => ({ phase: 'ready_managed' })}
        />
      </QueryClientProvider>,
    )

    await openSidebarView(/Server & devices/)
    const lanToggle = screen.getByLabelText('Allow devices on my network')
    fireEvent.click(lanToggle)

    expect(
      await screen.findByRole('alert', { name: '' }),
    ).toHaveTextContent('sync boom')
    await waitFor(() => {
      expect(lanToggle).not.toBeDisabled()
    })
  })

  it('keeps_lan_toggle_disabled_until_recovery_probe_finishes', async () => {
    let resolveEffective: ((value: boolean) => void) | undefined
    const resolveLanEnabled = vi.fn(
      () =>
        new Promise<boolean>((resolve) => {
          resolveEffective = resolve
        }),
    )
    const onLanEnabledChange = vi
      .fn()
      .mockRejectedValue('cannot save LAN preference')
    const client = createFakeClient()
    render(
      <QueryClientProvider
        client={
          new QueryClient({
            defaultOptions: {
              queries: { retry: false },
              mutations: { retry: false },
            },
          })
        }
      >
        <App
          client={client}
          baseUrl="http://127.0.0.1:32400"
          onLanEnabledChange={onLanEnabledChange}
          resolveLanEnabled={resolveLanEnabled}
          resolveSidecarStartup={async () => ({ phase: 'ready_managed' })}
        />
      </QueryClientProvider>,
    )

    await openSidebarView(/Server & devices/)
    const lanToggle = screen.getByLabelText('Allow devices on my network')
    fireEvent.click(lanToggle)

    await waitFor(() => {
      expect(onLanEnabledChange).toHaveBeenCalledTimes(1)
    })
    expect(lanToggle).toBeDisabled()
    resolveEffective?.(true)
    await waitFor(() => {
      expect(lanToggle).not.toBeDisabled()
      expect(lanToggle).toBeChecked()
    })
  })

  it('syncs_lan_toggle_to_effective_enabled_when_rejected_starting_from_enabled', async () => {
    const onLanEnabledChange = vi
      .fn()
      .mockRejectedValue('cannot save LAN preference')
    const resolveLanEnabled = vi.fn().mockResolvedValue(true)
    const client = createFakeClient()
    render(
      <QueryClientProvider
        client={
          new QueryClient({
            defaultOptions: {
              queries: { retry: false },
              mutations: { retry: false },
            },
          })
        }
      >
        <App
          client={client}
          baseUrl="http://127.0.0.1:32400"
          initialLanEnabled={true}
          onLanEnabledChange={onLanEnabledChange}
          resolveLanEnabled={resolveLanEnabled}
          resolveSidecarStartup={async () => ({ phase: 'ready_managed' })}
        />
      </QueryClientProvider>,
    )

    await openSidebarView(/Server & devices/)
    const lanToggle = screen.getByLabelText('Allow devices on my network')
    expect(lanToggle).toBeChecked()
    fireEvent.click(lanToggle)

    await waitFor(() => {
      expect(onLanEnabledChange).toHaveBeenCalledWith(false)
    })
    await waitFor(() => {
      expect(resolveLanEnabled).toHaveBeenCalledTimes(1)
      expect(lanToggle).toBeChecked()
    })
  })

  it('syncs_lan_toggle_to_effective_mode_when_change_is_rejected', async () => {
    const onLanEnabledChange = vi
      .fn()
      .mockRejectedValue('cannot save LAN preference')
    const resolveLanEnabled = vi.fn().mockResolvedValue(true)
    const client = createFakeClient()
    render(
      <QueryClientProvider
        client={
          new QueryClient({
            defaultOptions: {
              queries: { retry: false },
              mutations: { retry: false },
            },
          })
        }
      >
        <App
          client={client}
          baseUrl="http://127.0.0.1:32400"
          onLanEnabledChange={onLanEnabledChange}
          resolveLanEnabled={resolveLanEnabled}
          resolveSidecarStartup={async () => ({ phase: 'ready_managed' })}
        />
      </QueryClientProvider>,
    )

    await openSidebarView(/Server & devices/)
    const lanToggle = screen.getByLabelText('Allow devices on my network')
    expect(lanToggle).not.toBeChecked()
    fireEvent.click(lanToggle)

    await waitFor(() => {
      expect(onLanEnabledChange).toHaveBeenCalledWith(true)
    })
    await waitFor(() => {
      expect(resolveLanEnabled).toHaveBeenCalledTimes(1)
      expect(lanToggle).toBeChecked()
    })
  })

  it('disables_lan_toggle_while_change_is_pending', async () => {
    let resolveChange: (() => void) | undefined
    const onLanEnabledChange = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveChange = resolve
        }),
    )
    const client = createFakeClient()
    render(
      <QueryClientProvider
        client={
          new QueryClient({
            defaultOptions: {
              queries: { retry: false },
              mutations: { retry: false },
            },
          })
        }
      >
        <App
          client={client}
          baseUrl="http://127.0.0.1:32400"
          onLanEnabledChange={onLanEnabledChange}
          resolveSidecarStartup={async () => ({ phase: 'ready_managed' })}
        />
      </QueryClientProvider>,
    )

    await openSidebarView(/Server & devices/)
    const lanToggle = screen.getByLabelText('Allow devices on my network')
    fireEvent.click(lanToggle)

    await waitFor(() => {
      expect(lanToggle).toBeDisabled()
    })

    resolveChange?.()
    await waitFor(() => {
      expect(lanToggle).not.toBeDisabled()
    })
  })

  it('keeps LAN enabled after leaving Server devices and returning', async () => {
    const client = createFakeClient()
    render(
      <QueryClientProvider
        client={
          new QueryClient({
            defaultOptions: {
              queries: { retry: false },
              mutations: { retry: false },
            },
          })
        }
      >
        <App
          client={client}
          baseUrl="http://127.0.0.1:32400"
          resolveLanAddress={async () => null}
        />
      </QueryClientProvider>,
    )

    await openSidebarView(/Server & devices/)
    const lanToggle = screen.getByLabelText('Allow devices on my network')
    expect(lanToggle).not.toBeChecked()

    fireEvent.click(lanToggle)
    expect(lanToggle).toBeChecked()
    expect(screen.getByRole('button', { name: 'Show PIN' })).toBeEnabled()

    await openSidebarView(/^Movies/)
    await openSidebarView(/Server & devices/)

    const lanToggleAgain = screen.getByLabelText('Allow devices on my network')
    expect(lanToggleAgain).toBeChecked()
    expect(screen.getByRole('button', { name: 'Show PIN' })).toBeEnabled()
  })

  it('opens the TV Shows browse grid from the sidebar', async () => {
    const client = createFakeClient({
      listLibraries: vi.fn().mockResolvedValue([
        {
          id: 'lib-tv',
          name: 'Series',
          kind: 'tv',
          path: '/tv',
          hidden: false,
        },
      ]),
      listShows: vi.fn().mockResolvedValue([
        {
          id: 'show-bear',
          title: 'The Bear',
          libraryId: 'lib-tv',
          posterUrl: null,
          seasonCount: 3,
          episodeCount: 28,
        },
      ]),
    })
    renderApp(client)

    await openSidebarView(/^TV Shows/)

    expect(
      await screen.findByRole('heading', { name: 'All shows · 1 · A–Z' }),
    ).toBeTruthy()
    expect(screen.getByText('The Bear')).toBeTruthy()
    expect(screen.getByText('3 seasons')).toBeTruthy()
  })

  it('opens the Memories browse view from the sidebar', async () => {
    const client = createFakeClient({
      listMemories: vi.fn().mockResolvedValue([
        {
          id: 'memory:lib-mem:/pics/summer.jpg',
          libraryId: 'lib-mem',
          path: '/pics/summer.jpg',
          mediaKind: 'photo',
          takenAt: '2024-08-01T09:00:00Z',
        },
      ]),
    })
    renderApp(client)

    await openSidebarView(/^Memories/)

    expect(await screen.findByRole('heading', { name: 'Memories' })).toBeTruthy()
    expect(
      await screen.findByRole('heading', { name: 'August 2024' }),
    ).toBeTruthy()
  })
})

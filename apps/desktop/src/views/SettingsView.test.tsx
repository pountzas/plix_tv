import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { plixClientGreekFreeTvMocks } from '../api/plixClientTestExtras'
import type { PlixClient } from '../api/types'
import { useWatchOnPreferencesStore } from '../stores/watchOnPreferencesStore'
import { readWatchOnPreferences } from './watchOnPreferences'
import { SettingsView } from './SettingsView'
import { WatchOnRow } from './WatchOnRow'

const paths = {
  databasePath: 'C:\\Users\\nik\\AppData\\Roaming\\com.plixtv.desktop\\media.db',
  logDir: 'C:\\Users\\nik\\AppData\\Roaming\\com.plixtv.desktop\\logs',
  mediaServerPort: 32400,
}

function createClient(): PlixClient {
  return {
    listLibraries: vi.fn(),
    createLibrary: vi.fn(),
    listMovies: vi.fn().mockResolvedValue([]),
    getMovie: vi.fn(),
    listMovieVersions: vi.fn().mockResolvedValue([]),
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
    checkHealth: vi.fn(),
    listDevices: vi.fn(),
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
    ...plixClientGreekFreeTvMocks(),
  }
}

function renderView(
  props: Partial<ComponentProps<typeof SettingsView>> = {},
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <SettingsView
        client={createClient()}
        resolveAppPaths={vi.fn().mockResolvedValue(paths)}
        resolveAppVersion={vi.fn().mockResolvedValue('0.1.0')}
        resolveTmdbConfigured={vi.fn().mockResolvedValue(true)}
        onOpenLogFolder={vi.fn().mockResolvedValue(undefined)}
        {...props}
      />
    </QueryClientProvider>,
  )
}

describe('SettingsView', () => {
  beforeEach(() => {
    useWatchOnPreferencesStore.setState({
      prefs: readWatchOnPreferences(),
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('shows_server_playback_metadata_and_app_rows', async () => {
    renderView()

    expect(await screen.findByText('32400')).toBeTruthy()
    expect(screen.getByText(paths.databasePath)).toBeTruthy()
    expect(screen.getByText('Bundled mpv')).toBeTruthy()
    expect(screen.getByText('ffprobe')).toBeTruthy()
    expect(screen.getByText(/Direct play only for now/)).toBeTruthy()
    expect(screen.getByText('Configured')).toBeTruthy()
    expect(
      screen.getByText('Plix TV desktop 0.1.0 · API 0.3.0-slice3'),
    ).toBeTruthy()
    expect(screen.getByText(paths.logDir)).toBeTruthy()
  })

  it('marks_design_ahead_rows_disabled', async () => {
    renderView()

    expect(
      await screen.findByRole('group', { name: 'Default subtitles' }),
    ).toHaveAttribute('aria-disabled', 'true')
    expect(
      screen.getByRole('group', { name: 'Start with Windows' }),
    ).toHaveAttribute('aria-disabled', 'true')
  })

  it('open_folder_invokes_callback', async () => {
    const onOpenLogFolder = vi.fn().mockResolvedValue(undefined)
    renderView({ onOpenLogFolder })

    await screen.findByText(paths.logDir)
    fireEvent.click(screen.getByRole('button', { name: 'Open folder' }))
    expect(onOpenLogFolder).toHaveBeenCalledTimes(1)
  })

  it('shows_where_to_watch_region_ticks_and_show_all_toggle', async () => {
    renderView()

    expect(await screen.findByRole('heading', { name: 'Where to watch' })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Watch region/i })).toBeTruthy()
    expect(screen.getByText('GR')).toBeTruthy()
    expect(screen.getByText('Greece')).toBeTruthy()
    expect(screen.getByRole('checkbox', { name: 'Netflix' })).toBeTruthy()
    expect(screen.getByRole('checkbox', { name: 'Cosmote TV' })).toBeTruthy()
    expect(screen.getByRole('switch', { name: 'Show all services' })).toBeTruthy()
    expect(screen.getByRole('switch', { name: 'Show all services' })).not.toBeChecked()
  })

  it('persists_region_and_ticks_in_desktop_local_storage', async () => {
    const storage = {
      data: {} as Record<string, string>,
      getItem(key: string) {
        return this.data[key] ?? null
      },
      setItem(key: string, value: string) {
        this.data[key] = value
      },
      removeItem(key: string) {
        const next = { ...this.data }
        Reflect.deleteProperty(next, key)
        this.data = next
      },
      clear() {
        this.data = {}
      },
      key() {
        return null
      },
      get length() {
        return 0
      },
    }
    vi.stubGlobal('localStorage', storage)
    useWatchOnPreferencesStore.setState({
      prefs: readWatchOnPreferences(storage),
    })

    renderView()

    fireEvent.click(await screen.findByRole('button', { name: /Watch region/i }))
    fireEvent.click(screen.getByRole('button', { name: 'DE Germany' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Netflix' }))
    fireEvent.click(screen.getByRole('switch', { name: 'Show all services' }))

    expect(storage.data['plix.desktop.watchRegion']).toBe('DE')
    expect(storage.data['plix.desktop.watchSubscribedProviderIds']).toBe('[8]')
    expect(storage.data['plix.desktop.watchShowAllServices']).toBe('true')
  })

  it('watch_on_row_requests_region_after_setRegion_in_store', async () => {
    const getMovieWatchProviders = vi.fn().mockResolvedValue({
      region: 'DE',
      providers: [
        {
          providerId: 8,
          name: 'Netflix',
          logoUrl: null,
          monetization: 'flatrate',
          displayPriority: 1,
        },
      ],
    })
    useWatchOnPreferencesStore.getState().setRegion('DE')

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    render(
      <QueryClientProvider client={queryClient}>
        <WatchOnRow
          catalog="movie"
          catalogId="movie-heat"
          client={{ getMovieWatchProviders } as unknown as PlixClient}
          baseUrl="http://127.0.0.1:32400"
        />
      </QueryClientProvider>,
    )

    await waitFor(() => {
      expect(getMovieWatchProviders).toHaveBeenCalledWith('movie-heat', 'DE')
    })
  })
})
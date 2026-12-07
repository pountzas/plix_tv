import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { PlixClient } from '../api/types'
import { SettingsView } from './SettingsView'

const paths = {
  databasePath: 'C:\\Users\\nik\\AppData\\Roaming\\com.plixtv.desktop\\media.db',
  logDir: 'C:\\Users\\nik\\AppData\\Roaming\\com.plixtv.desktop\\logs',
  mediaServerPort: 32400,
}

function createClient(): PlixClient {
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
    createPlaybackSession: vi.fn(),
    scanLibrary: vi.fn(),
    getLibraryScanStatus: vi.fn(),
    getContinueWatching: vi.fn(),
    startPairing: vi.fn(),
    checkHealth: vi.fn(),
    listDevices: vi.fn(),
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
})
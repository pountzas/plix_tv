import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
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

    await screen.findByText('Default subtitles')
    const designAhead = screen.getAllByText(/design-ahead/i)
    expect(designAhead.length).toBeGreaterThan(0)
    for (const row of designAhead) {
      expect(row.closest('.settings-row--disabled')).toBeTruthy()
    }
  })

  it('open_folder_invokes_callback', async () => {
    const onOpenLogFolder = vi.fn().mockResolvedValue(undefined)
    renderView({ onOpenLogFolder })

    fireEvent.click(await screen.findByRole('button', { name: /Open folder/i }))
    await waitFor(() => {
      expect(onOpenLogFolder).toHaveBeenCalledTimes(1)
    })
  })
})
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ComponentProps } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { plixClientGreekFreeTvMocks } from '../api/plixClientTestExtras'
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
    ...plixClientGreekFreeTvMocks(),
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
          isAdmin: false,
          maxPegi: null,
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

  it('shows_admin_no_limit_for_admin_devices', async () => {
    const client = createClient({
      listDevices: vi.fn().mockResolvedValue([
        {
          id: 'adult-a',
          name: 'Adult A',
          kind: 'phone',
          lastSeenAt: Date.parse('2026-10-05T12:00:00Z'),
          isAdmin: true,
          maxPegi: null,
        },
      ]),
    })

    renderView(client)

    expect(await screen.findByText('Adult A')).toBeTruthy()
    expect(screen.getByText('Admin, no limit')).toBeTruthy()
    expect(screen.queryByLabelText('PEGI limit for Adult A')).toBeNull()
  })

  it('grant_admin_after_confirmation', async () => {
    const patchDeviceAdmin = vi.fn().mockResolvedValue(undefined)
    const client = createClient({
      listDevices: vi.fn().mockResolvedValue([
        {
          id: 'kid-16',
          name: 'Kid 16',
          kind: 'phone',
          lastSeenAt: Date.parse('2026-10-05T12:00:00Z'),
          isAdmin: false,
          maxPegi: 16,
        },
      ]),
      patchDeviceAdmin,
    })

    renderView(client)

    fireEvent.click(await screen.findByLabelText('Admin for Kid 16'))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm admin' }))

    await waitFor(() => {
      expect(patchDeviceAdmin).toHaveBeenCalledWith('kid-16', true)
    })
  })

  it('set_pegi_limit_after_confirmation', async () => {
    const patchDeviceParentalLimit = vi.fn().mockResolvedValue(undefined)
    const client = createClient({
      listDevices: vi.fn().mockResolvedValue([
        {
          id: 'kid-12',
          name: 'Kid 12',
          kind: 'phone',
          lastSeenAt: Date.parse('2026-10-05T12:00:00Z'),
          isAdmin: false,
          maxPegi: 12,
        },
      ]),
      patchDeviceParentalLimit,
    })

    renderView(client)

    fireEvent.change(await screen.findByLabelText('PEGI limit for Kid 12'), {
      target: { value: '16' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm PEGI' }))

    await waitFor(() => {
      expect(patchDeviceParentalLimit).toHaveBeenCalledWith('kid-12', 16)
    })
  })

  it('four_phone_household_configuration', async () => {
    const patchDeviceAdmin = vi.fn().mockResolvedValue(undefined)
    const patchDeviceParentalLimit = vi.fn().mockResolvedValue(undefined)
    const household = [
      {
        id: 'adult-a',
        name: 'Adult A',
        kind: 'phone' as const,
        lastSeenAt: Date.parse('2026-10-05T12:00:00Z'),
        isAdmin: false,
        maxPegi: null,
      },
      {
        id: 'adult-b',
        name: 'Adult B',
        kind: 'phone' as const,
        lastSeenAt: Date.parse('2026-10-05T12:00:00Z'),
        isAdmin: false,
        maxPegi: null,
      },
      {
        id: 'kid-16',
        name: 'Kid 16',
        kind: 'phone' as const,
        lastSeenAt: Date.parse('2026-10-05T12:00:00Z'),
        isAdmin: false,
        maxPegi: null,
      },
      {
        id: 'kid-12',
        name: 'Kid 12',
        kind: 'phone' as const,
        lastSeenAt: Date.parse('2026-10-05T12:00:00Z'),
        isAdmin: false,
        maxPegi: null,
      },
    ]
    const client = createClient({
      listDevices: vi.fn().mockResolvedValue(household),
      patchDeviceAdmin,
      patchDeviceParentalLimit,
    })

    renderView(client)

    expect(await screen.findByText('Adult A')).toBeTruthy()

    for (const name of ['Adult A', 'Adult B']) {
      fireEvent.click(screen.getByLabelText(`Admin for ${name}`))
      fireEvent.click(screen.getByRole('button', { name: 'Confirm admin' }))
    }

    fireEvent.change(screen.getByLabelText('PEGI limit for Kid 16'), {
      target: { value: '16' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm PEGI' }))

    fireEvent.change(screen.getByLabelText('PEGI limit for Kid 12'), {
      target: { value: '12' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Confirm PEGI' }))

    await waitFor(() => {
      expect(patchDeviceAdmin).toHaveBeenCalledWith('adult-a', true)
    })
    expect(patchDeviceAdmin).toHaveBeenCalledWith('adult-b', true)
    expect(patchDeviceParentalLimit).toHaveBeenCalledWith('kid-16', 16)
    expect(patchDeviceParentalLimit).toHaveBeenCalledWith('kid-12', 12)
  })

  it('revoke_admin_after_confirmation', async () => {
    const patchDeviceAdmin = vi.fn().mockResolvedValue(undefined)
    const client = createClient({
      listDevices: vi.fn().mockResolvedValue([
        {
          id: 'adult-a',
          name: 'Adult A',
          kind: 'phone',
          lastSeenAt: Date.parse('2026-10-05T12:00:00Z'),
          isAdmin: true,
          maxPegi: null,
        },
      ]),
      patchDeviceAdmin,
    })

    renderView(client)

    fireEvent.click(await screen.findByLabelText('Admin for Adult A'))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm admin' }))

    await waitFor(() => {
      expect(patchDeviceAdmin).toHaveBeenCalledWith('adult-a', false)
    })
  })

  it('cancel_admin_confirmation_without_patch', async () => {
    const patchDeviceAdmin = vi.fn().mockResolvedValue(undefined)
    const client = createClient({
      listDevices: vi.fn().mockResolvedValue([
        {
          id: 'kid-16',
          name: 'Kid 16',
          kind: 'phone',
          lastSeenAt: Date.parse('2026-10-05T12:00:00Z'),
          isAdmin: false,
          maxPegi: 16,
        },
      ]),
      patchDeviceAdmin,
    })

    renderView(client)

    const adminToggle = await screen.findByLabelText('Admin for Kid 16')
    fireEvent.click(adminToggle)
    expect(screen.getByRole('button', { name: 'Confirm admin' })).toBeTruthy()

    fireEvent.click(adminToggle)
    expect(screen.queryByRole('button', { name: 'Confirm admin' })).toBeNull()
    expect(patchDeviceAdmin).not.toHaveBeenCalled()

    fireEvent.click(adminToggle)
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(patchDeviceAdmin).not.toHaveBeenCalled()
  })

  it('cancel_pegi_confirmation_without_patch', async () => {
    const patchDeviceParentalLimit = vi.fn().mockResolvedValue(undefined)
    const client = createClient({
      listDevices: vi.fn().mockResolvedValue([
        {
          id: 'kid-12',
          name: 'Kid 12',
          kind: 'phone',
          lastSeenAt: Date.parse('2026-10-05T12:00:00Z'),
          isAdmin: false,
          maxPegi: 12,
        },
      ]),
      patchDeviceParentalLimit,
    })

    renderView(client)

    fireEvent.change(await screen.findByLabelText('PEGI limit for Kid 12'), {
      target: { value: '16' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(patchDeviceParentalLimit).not.toHaveBeenCalled()
  })

  it('shows_admin_no_limit_after_grant_admin_refetch', async () => {
    const patchDeviceAdmin = vi.fn().mockResolvedValue(undefined)
    const listDevices = vi
      .fn()
      .mockResolvedValueOnce([
        {
          id: 'kid-16',
          name: 'Kid 16',
          kind: 'phone',
          lastSeenAt: Date.parse('2026-10-05T12:00:00Z'),
          isAdmin: false,
          maxPegi: 16,
        },
      ])
      .mockResolvedValueOnce([
        {
          id: 'kid-16',
          name: 'Kid 16',
          kind: 'phone',
          lastSeenAt: Date.parse('2026-10-05T12:00:00Z'),
          isAdmin: true,
          maxPegi: null,
        },
      ])
    const client = createClient({ listDevices, patchDeviceAdmin })

    renderView(client)

    fireEvent.click(await screen.findByLabelText('Admin for Kid 16'))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm admin' }))

    await waitFor(() => {
      expect(patchDeviceAdmin).toHaveBeenCalledWith('kid-16', true)
    })
    expect(await screen.findByText('Admin, no limit')).toBeTruthy()
    expect(screen.queryByLabelText('PEGI limit for Kid 16')).toBeNull()
  })

  it('shows_alert_when_device_patch_fails', async () => {
    const patchDeviceAdmin = vi
      .fn()
      .mockRejectedValue(new Error('patchDeviceAdmin failed: 500'))
    const client = createClient({
      listDevices: vi.fn().mockResolvedValue([
        {
          id: 'kid-16',
          name: 'Kid 16',
          kind: 'phone',
          lastSeenAt: Date.parse('2026-10-05T12:00:00Z'),
          isAdmin: false,
          maxPegi: 16,
        },
      ]),
      patchDeviceAdmin,
    })

    renderView(client)

    fireEvent.click(await screen.findByLabelText('Admin for Kid 16'))
    fireEvent.click(screen.getByRole('button', { name: 'Confirm admin' }))

    expect(
      await screen.findByText('patchDeviceAdmin failed: 500'),
    ).toBeTruthy()
  })
})
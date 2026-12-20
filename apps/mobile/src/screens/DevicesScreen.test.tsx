/* eslint-disable @typescript-eslint/no-deprecated -- react-test-renderer smoke tests */
/* eslint-disable import/first -- vi.mock must load before DevicesScreen */
import { beforeEach, expect, test, vi } from 'vitest'

const listDevices = vi.fn()
const patchDeviceParentalLimit = vi.fn()

vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
}))

vi.mock('../api/client', () => ({
  createClient: () => ({
    listDevices,
    getServerInfo: async () => ({
      name: 'NIKOS-PC',
      version: '1',
      apiVersion: '1',
    }),
    probeServerHealth: async () => ({ online: true, latencyMs: 12 }),
    patchDeviceParentalLimit,
  }),
}))

import type * as React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import TestRenderer, { act } from 'react-test-renderer'
import { PAIRING_KEY } from '../pairing/pairingStore'
import { DevicesScreen } from './DevicesScreen'

const pairingJson = JSON.stringify({
  baseUrl: 'https://192.168.1.5:32400',
  token: 'tok',
  deviceId: 'admin-phone',
  certSha256: 'a'.repeat(64),
})

const getItemMock = vi.fn(async (_key: string): Promise<string | null> => null)

const store = {
  getItem: (key: string) => getItemMock(key),
  setItem: vi.fn(async () => undefined),
  deleteItem: vi.fn(async () => undefined),
}

beforeEach(() => {
  getItemMock.mockReset()
  listDevices.mockReset()
  patchDeviceParentalLimit.mockReset()
  getItemMock.mockImplementation(async (key) => (key === PAIRING_KEY ? pairingJson : null))
})

async function renderDevices(viewerDeviceId: string) {
  getItemMock.mockImplementation(async (key) =>
    key === PAIRING_KEY
      ? JSON.stringify({ ...JSON.parse(pairingJson), deviceId: viewerDeviceId })
      : null,
  )
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  let view: TestRenderer.ReactTestRenderer | undefined
  await act(async () => {
    view = TestRenderer.create(
      <QueryClientProvider client={queryClient}>
        <DevicesScreen onNeedPair={() => undefined} store={store} />
      </QueryClientProvider>,
    )
    await Promise.resolve()
  })
  if (view === undefined) {
    throw new Error('render failed')
  }
  return view
}

test('admin phone shows editable PEGI control on non-admin rows', async () => {
  listDevices.mockResolvedValue([
    { id: 'admin-phone', name: 'Admin', kind: 'phone', isAdmin: true, maxPegi: null },
    { id: 'kid-phone', name: 'Kid', kind: 'phone', isAdmin: false, maxPegi: 12 },
  ])
  const view = await renderDevices('admin-phone')
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 0)
    })
  })
  await vi.waitFor(() => {
    const json = JSON.stringify(view.toJSON())
    expect(json).toContain('PEGI 12')
    expect(json).toContain('Change age limit')
  })
})

test('non-admin phone does not show editable PEGI control', async () => {
  listDevices.mockResolvedValue([
    { id: 'kid-phone', name: 'Kid', kind: 'phone', isAdmin: false, maxPegi: 12 },
  ])
  const view = await renderDevices('kid-phone')
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 0)
    })
  })
  await vi.waitFor(() => {
    const json = JSON.stringify(view.toJSON())
    expect(json).toContain('PEGI 12')
    expect(json).not.toContain('Change age limit')
  })
})
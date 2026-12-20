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
import { devicesPegiUpdateFailedMessage } from './devicesScreenCopy'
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
  patchDeviceParentalLimit.mockResolvedValue(undefined)
  getItemMock.mockImplementation(async (key) => (key === PAIRING_KEY ? pairingJson : null))
})

async function flushUi() {
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 0)
    })
  })
}

async function renderDevices(viewerDeviceId: string) {
  getItemMock.mockImplementation(async (key) =>
    key === PAIRING_KEY
      ? JSON.stringify({ ...JSON.parse(pairingJson), deviceId: viewerDeviceId })
      : null,
  )
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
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

function pressableByA11yLabel(
  root: TestRenderer.ReactTestInstance,
  label: string,
): TestRenderer.ReactTestInstance {
  const matches = root.findAll(
    (node) =>
      node.props.accessibilityLabel === label && typeof node.props.onPress === 'function',
  )
  if (matches.length === 0) {
    throw new Error(`Pressable not found: ${label}`)
  }
  return matches[0]
}

function pressOptionWithLabel(root: TestRenderer.ReactTestInstance, optionLabel: string) {
  const matches = root.findAll(
    (node) =>
      typeof node.props.onPress === 'function' &&
      node
        .findAll(
          (child) =>
            typeof child.props.children === 'string' && child.props.children === optionLabel,
        )
        .length > 0,
  )
  if (matches.length === 0) {
    throw new Error(`Option not found: ${optionLabel}`)
  }
  act(() => {
    matches[0].props.onPress()
  })
}

async function seedAdminAndKidDevices() {
  listDevices.mockResolvedValue([
    { id: 'admin-phone', name: 'Admin', kind: 'phone', isAdmin: true, maxPegi: null },
    { id: 'kid-phone', name: 'Kid', kind: 'phone', isAdmin: false, maxPegi: 12 },
  ])
  const view = await renderDevices('admin-phone')
  await flushUi()
  await vi.waitFor(() => {
    expect(JSON.stringify(view.toJSON())).toContain('Change age limit')
  })
  return view
}

test('admin phone shows editable PEGI control on non-admin rows', async () => {
  const view = await seedAdminAndKidDevices()
  const json = JSON.stringify(view.toJSON())
  expect(json).toContain('PEGI 12')
  expect(json).toContain('Change age limit')
})

test('non-admin phone does not show editable PEGI control', async () => {
  listDevices.mockResolvedValue([
    { id: 'kid-phone', name: 'Kid', kind: 'phone', isAdmin: false, maxPegi: 12 },
  ])
  const view = await renderDevices('kid-phone')
  await flushUi()
  await vi.waitFor(() => {
    const json = JSON.stringify(view.toJSON())
    expect(json).toContain('PEGI 12')
    expect(json).not.toContain('Change age limit')
  })
})

test('admin can set PEGI 16 and clear to no limit via the picker', async () => {
  const view = await seedAdminAndKidDevices()
  act(() => {
    pressableByA11yLabel(view.root, 'Change age limit').props.onPress()
  })
  pressOptionWithLabel(view.root, 'PEGI 16')
  await flushUi()
  await vi.waitFor(() => {
    expect(patchDeviceParentalLimit).toHaveBeenCalledWith('kid-phone', 16)
  })

  patchDeviceParentalLimit.mockClear()
  act(() => {
    pressableByA11yLabel(view.root, 'Change age limit').props.onPress()
  })
  pressOptionWithLabel(view.root, 'No limit')
  await flushUi()
  await vi.waitFor(() => {
    expect(patchDeviceParentalLimit).toHaveBeenCalledWith('kid-phone', null)
  })
})

test('shows an inline error when updating the age limit fails', async () => {
  patchDeviceParentalLimit.mockRejectedValue(new Error('network'))
  const view = await seedAdminAndKidDevices()
  act(() => {
    pressableByA11yLabel(view.root, 'Change age limit').props.onPress()
  })
  pressOptionWithLabel(view.root, 'PEGI 16')
  await flushUi()
  await vi.waitFor(() => {
    expect(JSON.stringify(view.toJSON())).toContain(devicesPegiUpdateFailedMessage)
  })
})
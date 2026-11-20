import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import * as React from 'react'
import TestRenderer, { act } from 'react-test-renderer'
import type { ReactTestInstance } from 'react-test-renderer'
import { beforeEach, expect, test, vi } from 'vitest'
import { PAIRING_KEY } from '../pairing/pairingStore'
import { PLAYBACK_PREFS_KEY } from '../settings/playbackPrefs'
import { SettingsScreen } from './SettingsScreen'

const getItemMock = vi.fn<(key: string) => Promise<string | null>>()
const setItemMock = vi.fn(async () => undefined)
const deleteItemMock = vi.fn(async () => undefined)

const stableAdapter = {
  getItem: (key: string) => getItemMock(key),
  setItem: setItemMock,
  deleteItem: deleteItemMock,
}

const pairing = {
  baseUrl: 'https://10.0.0.8:32400',
  certSha256: 'a'.repeat(64),
  token: 'super-secret-token-never-show',
  deviceId: 'phone-self',
}

const deleteDeviceMock = vi.fn(async () => undefined)
const probeHealthMock = vi.fn(async () => ({ online: true, latencyMs: 12 }))
const getServerInfoMock = vi.fn(async () => ({
  name: 'NIKOS-PC',
  version: '0.1.0',
  apiVersion: '0.3.0-slice3',
}))
const listDevicesMock = vi.fn(async () => [
  { id: 'phone-self', name: 'Pixel 8', kind: 'phone' as const },
])

vi.mock('../pairing/secureStoreAdapter', () => ({
  createSecureStoreAdapter: () => stableAdapter,
}))

vi.mock('../api/client', () => ({
  createClient: () => ({
    deleteDevice: deleteDeviceMock,
    probeServerHealth: probeHealthMock,
    getServerInfo: getServerInfoMock,
    listDevices: listDevicesMock,
  }),
}))

function collectText(root: ReactTestInstance): string {
  return root
    .findAll((node) => typeof node.children[0] === 'string')
    .map((node) => String(node.children[0]))
    .join('\n')
}

beforeEach(() => {
  deleteDeviceMock.mockClear()
  probeHealthMock.mockClear()
  getServerInfoMock.mockClear()
  listDevicesMock.mockClear()
  setItemMock.mockClear()
  deleteItemMock.mockClear()
  getItemMock.mockReset()
  getItemMock.mockImplementation(async (key) => {
    if (key === PAIRING_KEY) {
      return JSON.stringify(pairing)
    }
    if (key === PLAYBACK_PREFS_KEY) {
      return JSON.stringify({ subtitles: 'off', audioLanguage: 'en' })
    }
    return null
  })
})

test('SettingsScreen never renders the bearer token value', async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  let tree!: TestRenderer.ReactTestRenderer
  await act(async () => {
    tree = TestRenderer.create(
      <QueryClientProvider client={client}>
        <SettingsScreen onNeedPair={() => undefined} store={stableAdapter} />
      </QueryClientProvider>,
    )
    await new Promise((resolve) => {
      setTimeout(resolve, 0)
    })
  })
  const text = collectText(tree.root)
  expect(text).not.toContain('super-secret-token-never-show')
  expect(text).toContain('Saved securely')
})

test('SettingsScreen unpair clears pairing and calls onNeedPair', async () => {
  const onNeedPair = vi.fn()
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  let tree!: TestRenderer.ReactTestRenderer
  await act(async () => {
    tree = TestRenderer.create(
      <QueryClientProvider client={queryClient}>
        <SettingsScreen onNeedPair={onNeedPair} store={stableAdapter} />
      </QueryClientProvider>,
    )
    await new Promise((resolve) => {
      setTimeout(resolve, 0)
    })
  })
  const unpair = tree.root.findByProps({ testID: 'settings-unpair' })
  await act(async () => {
    unpair.props.onPress()
    await new Promise((resolve) => {
      setTimeout(resolve, 0)
    })
  })
  expect(deleteDeviceMock).toHaveBeenCalledWith('phone-self')
  expect(deleteItemMock).toHaveBeenCalledWith(PAIRING_KEY)
  expect(onNeedPair).toHaveBeenCalled()
})

test('SettingsScreen check connection runs health and server probes', async () => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  let tree!: TestRenderer.ReactTestRenderer
  await act(async () => {
    tree = TestRenderer.create(
      <QueryClientProvider client={queryClient}>
        <SettingsScreen onNeedPair={() => undefined} store={stableAdapter} />
      </QueryClientProvider>,
    )
    await new Promise((resolve) => {
      setTimeout(resolve, 0)
    })
  })
  const check = tree.root.findByProps({ testID: 'settings-check-connection' })
  await act(async () => {
    check.props.onPress()
    await new Promise((resolve) => {
      setTimeout(resolve, 0)
    })
  })
  expect(probeHealthMock).toHaveBeenCalled()
  expect(getServerInfoMock).toHaveBeenCalled()
  const text = collectText(tree.root)
  expect(text).toMatch(/GET \/health/)
  expect(text).toMatch(/GET \/api\/server/)
})
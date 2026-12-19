import { renderHook, waitFor } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'
import { createMemoryPlatformStorage } from '../../platform/tests/memoryStorage'
import { useSettingsScreen } from './useSettingsScreen'

const serverInfo = {
  name: 'NIKOS-PC',
  version: '0.4.0',
  apiVersion: '0.3.0-slice3',
}

vi.mock('../HomeScreen/createSecureClient', () => ({
  createSecureApiClient: () => ({
    serverInfo: vi.fn(async () => serverInfo),
    listDevices: vi.fn(async () => {
      throw new Error('devices unavailable')
    }),
    deleteDevice: vi.fn(),
  }),
}))

describe('useSettingsScreen', () => {
  test('keeps server reachable when listDevices fails', async () => {
    const storage = createMemoryPlatformStorage()
    const { result } = renderHook(() =>
      useSettingsScreen({
        serverUrl: 'https://192.168.1.9:32400',
        token: 'token',
        secureFetch: vi.fn(),
        storage,
        appVersion: '0.1.0',
        onUnpaired: () => undefined,
      }),
    )

    await waitFor(() => {
      expect(result.current.serverReachable).toBe(true)
    })
    expect(result.current.content.serverConnected).toBe(true)
    expect(result.current.ownDevice).toBeNull()
  })
})
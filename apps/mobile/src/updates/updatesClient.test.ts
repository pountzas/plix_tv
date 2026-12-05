/* eslint-disable @typescript-eslint/unbound-method -- vitest mocks on port methods */
import { expect, test, vi } from 'vitest'
import { createUpdatesClient, type UpdatesPort } from './updatesClient'

function fakePort(overrides: Partial<UpdatesPort> & { isEnabled: boolean }): UpdatesPort {
  return {
    checkForUpdateAsync: vi.fn(async () => ({ isAvailable: false })),
    fetchUpdateAsync: vi.fn(async () => {}),
    reloadAsync: vi.fn(async () => {}),
    currentlyRunning: { channel: 'production' },
    ...overrides,
  }
}

test('checkForUpdate is a no-op when updates are disabled', async () => {
  const port = fakePort({ isEnabled: false })
  const client = createUpdatesClient(port)

  const result = await client.checkForUpdate()

  expect(result).toEqual({ isAvailable: false })
  expect(port.checkForUpdateAsync).not.toHaveBeenCalled()
})

test('checkForUpdate forwards to expo-updates when enabled', async () => {
  const checkForUpdateAsync = vi.fn(async () => ({ isAvailable: true }))
  const port = fakePort({ isEnabled: true, checkForUpdateAsync })
  const client = createUpdatesClient(port)

  const result = await client.checkForUpdate()

  expect(checkForUpdateAsync).toHaveBeenCalledOnce()
  expect(result).toEqual({ isAvailable: true })
})

test('checkForUpdate propagates rejection when offline', async () => {
  const offline = new Error('Network request failed')
  const port = fakePort({
    isEnabled: true,
    checkForUpdateAsync: vi.fn(async () => {
      throw offline
    }),
  })
  const client = createUpdatesClient(port)

  await expect(client.checkForUpdate()).rejects.toBe(offline)
})

test('fetchUpdate and reload skip the native module when disabled', async () => {
  const port = fakePort({ isEnabled: false })
  const client = createUpdatesClient(port)

  await client.fetchUpdate()
  await client.reload()

  expect(port.fetchUpdateAsync).not.toHaveBeenCalled()
  expect(port.reloadAsync).not.toHaveBeenCalled()
})

test('fetchUpdate and reload call expo-updates when enabled', async () => {
  const fetchUpdateAsync = vi.fn(async () => {})
  const reloadAsync = vi.fn(async () => {})
  const port = fakePort({ isEnabled: true, fetchUpdateAsync, reloadAsync })
  const client = createUpdatesClient(port)

  await client.fetchUpdate()
  await client.reload()

  expect(fetchUpdateAsync).toHaveBeenCalledOnce()
  expect(reloadAsync).toHaveBeenCalledOnce()
})

test('fetchUpdate propagates rejection when offline', async () => {
  const offline = new Error('Network request failed')
  const port = fakePort({
    isEnabled: true,
    fetchUpdateAsync: vi.fn(async () => {
      throw offline
    }),
  })
  const client = createUpdatesClient(port)

  await expect(client.fetchUpdate()).rejects.toBe(offline)
})

test('currentlyRunning returns null when updates are disabled', () => {
  const port = fakePort({ isEnabled: false })
  const client = createUpdatesClient(port)

  expect(client.currentlyRunning()).toBeNull()
})

test('currentlyRunning exposes channel from expo-updates when enabled', () => {
  const port = fakePort({
    isEnabled: true,
    currentlyRunning: { channel: 'production', runtimeVersion: 'fingerprint-hash' },
  })
  const client = createUpdatesClient(port)

  expect(client.currentlyRunning()).toEqual({
    channel: 'production',
    runtimeVersion: 'fingerprint-hash',
  })
})
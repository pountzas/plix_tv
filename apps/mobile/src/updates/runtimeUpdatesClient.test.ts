import { expect, test, vi } from 'vitest'

const expoUpdates = vi.hoisted(() => ({
  isEnabled: true,
  channel: 'production' as string | null,
  runtimeVersion: null as string | null,
  checkForUpdateAsync: vi.fn(async () => ({ isAvailable: true })),
  fetchUpdateAsync: vi.fn(async () => ({ isNew: true })),
  reloadAsync: vi.fn(async () => {}),
}))

vi.mock('expo-updates', () => expoUpdates)

test('runtime client maps expo-updates fields onto the port', async () => {
  const { runtimeUpdatesClient } = await import('./runtimeUpdatesClient')
  expect(runtimeUpdatesClient.currentlyRunning()).toEqual({
    channel: 'production',
    runtimeVersion: undefined,
  })
  await expect(runtimeUpdatesClient.checkForUpdate()).resolves.toMatchObject({ isAvailable: true })
  await expect(runtimeUpdatesClient.fetchUpdate()).resolves.toBeUndefined()
})

test('runtime client maps null channel to undefined and passes through isEnabled false', async () => {
  expoUpdates.channel = null
  expoUpdates.isEnabled = false
  vi.resetModules()
  const { runtimeUpdatesClient } = await import('./runtimeUpdatesClient')

  expect(runtimeUpdatesClient.currentlyRunning()).toBeNull()
  await expect(runtimeUpdatesClient.checkForUpdate()).resolves.toEqual({ isAvailable: false })

  expoUpdates.channel = 'production'
  expoUpdates.isEnabled = true
})
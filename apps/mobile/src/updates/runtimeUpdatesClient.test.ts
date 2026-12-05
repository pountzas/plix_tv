import { expect, test, vi } from 'vitest'

const expoUpdates = vi.hoisted((): {
  isEnabled: boolean
  channel: string | null
  runtimeVersion: string | null
  updateId: string | null
  isEmbeddedLaunch: boolean
  checkForUpdateAsync: ReturnType<typeof vi.fn>
  fetchUpdateAsync: ReturnType<typeof vi.fn>
  reloadAsync: ReturnType<typeof vi.fn>
} => ({
  isEnabled: true,
  channel: 'production',
  runtimeVersion: null,
  updateId: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
  isEmbeddedLaunch: true,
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
    updateId: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
    isEmbeddedLaunch: true,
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
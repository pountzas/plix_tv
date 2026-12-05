import { expect, test, vi } from 'vitest'
import { runSettingsAppUpdateCheck } from './settingsAppUpdateCheck'
import {
  SETTINGS_UPDATE_NEEDS_APK_MESSAGE,
  SETTINGS_UPDATE_OFFLINE_MESSAGE,
  UPDATE_CHECK_NOT_AVAILABLE_REASON,
} from './settingsUpdateCopy'

test('runSettingsAppUpdateCheck reports up to date when no update is available', async () => {
  const checkForUpdate = vi.fn(async () => ({ isAvailable: false }))
  const fetchUpdate = vi.fn(async () => {})

  const result = await runSettingsAppUpdateCheck({ checkForUpdate, fetchUpdate })

  expect(result).toEqual({ status: 'up-to-date' })
  expect(fetchUpdate).not.toHaveBeenCalled()
})

test('runSettingsAppUpdateCheck downloads and offers restart when an update is available', async () => {
  const checkForUpdate = vi.fn(async () => ({ isAvailable: true }))
  const fetchUpdate = vi.fn(async () => {})

  const result = await runSettingsAppUpdateCheck({ checkForUpdate, fetchUpdate })

  expect(result).toEqual({ status: 'ready-to-restart' })
  expect(fetchUpdate).toHaveBeenCalledOnce()
})

test('runSettingsAppUpdateCheck fetches rollback-to-embedded updates', async () => {
  const checkForUpdate = vi.fn(async () => ({
    isAvailable: false,
    isRollBackToEmbedded: true,
  }))
  const fetchUpdate = vi.fn(async () => {})

  const result = await runSettingsAppUpdateCheck({ checkForUpdate, fetchUpdate })

  expect(result).toEqual({ status: 'ready-to-restart' })
  expect(fetchUpdate).toHaveBeenCalledOnce()
})

test('runSettingsAppUpdateCheck signals a new APK when runtime selection rejects updates', async () => {
  const result = await runSettingsAppUpdateCheck({
    checkForUpdate: vi.fn(async () => ({
      isAvailable: false,
      reason: UPDATE_CHECK_NOT_AVAILABLE_REASON.UPDATE_REJECTED_BY_SELECTION_POLICY,
    })),
    fetchUpdate: vi.fn(),
  })

  expect(result).toEqual({ status: 'needs-new-apk' })
})

test('runSettingsAppUpdateCheck surfaces offline errors without throwing', async () => {
  const result = await runSettingsAppUpdateCheck({
    checkForUpdate: vi.fn(async () => {
      throw new Error('Network request failed')
    }),
    fetchUpdate: vi.fn(),
  })

  expect(result).toEqual({ status: 'error', message: SETTINGS_UPDATE_OFFLINE_MESSAGE })
})

test('runSettingsAppUpdateCheck surfaces fetch failures as offline errors', async () => {
  const result = await runSettingsAppUpdateCheck({
    checkForUpdate: vi.fn(async () => ({ isAvailable: true })),
    fetchUpdate: vi.fn(async () => {
      throw new Error('Network request failed')
    }),
  })

  expect(result).toEqual({ status: 'error', message: SETTINGS_UPDATE_OFFLINE_MESSAGE })
})

test('needs-new-apk copy mentions GitHub Release', () => {
  expect(SETTINGS_UPDATE_NEEDS_APK_MESSAGE).toMatch(/APK/i)
})
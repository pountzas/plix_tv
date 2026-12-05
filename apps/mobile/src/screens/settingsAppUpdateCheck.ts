import {
  SETTINGS_UPDATE_OFFLINE_MESSAGE,
  UPDATE_CHECK_NOT_AVAILABLE_REASON,
} from './settingsUpdateCopy'
import type { UpdateCheckResponse } from '../updates/updatesClient'

export type SettingsUpdateCheckResult =
  | { status: 'up-to-date' }
  | { status: 'ready-to-restart' }
  | { status: 'needs-new-apk' }
  | { status: 'error'; message: string }

export type SettingsAppUpdateActions = {
  checkForUpdate: () => Promise<UpdateCheckResponse>
  fetchUpdate: () => Promise<void>
}

function shouldDownloadUpdate(check: UpdateCheckResponse): boolean {
  return check.isAvailable || check.isRollBackToEmbedded === true
}

function isIncompatibleRuntime(check: UpdateCheckResponse): boolean {
  return (
    check.reason === UPDATE_CHECK_NOT_AVAILABLE_REASON.UPDATE_REJECTED_BY_SELECTION_POLICY
  )
}

export async function runSettingsAppUpdateCheck(
  actions: SettingsAppUpdateActions,
): Promise<SettingsUpdateCheckResult> {
  let check: UpdateCheckResponse
  try {
    check = await actions.checkForUpdate()
  } catch {
    return { status: 'error', message: SETTINGS_UPDATE_OFFLINE_MESSAGE }
  }

  if (shouldDownloadUpdate(check)) {
    try {
      await actions.fetchUpdate()
      return { status: 'ready-to-restart' }
    } catch {
      return { status: 'error', message: SETTINGS_UPDATE_OFFLINE_MESSAGE }
    }
  }

  if (isIncompatibleRuntime(check)) {
    return { status: 'needs-new-apk' }
  }

  return { status: 'up-to-date' }
}
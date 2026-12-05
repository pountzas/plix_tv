import type { CurrentlyRunningUpdate } from '../updates/updatesClient'

export const SETTINGS_UPDATE_OFFLINE_MESSAGE =
  'Could not check for updates. Check your network connection.'

export const SETTINGS_UPDATE_NEEDS_APK_MESSAGE =
  'A new app version (APK) is needed for some updates. Install a new APK from the latest GitHub Release page.'

export const SETTINGS_UPDATE_DISABLED_MESSAGE =
  'Over-the-air updates are unavailable in this build.'

export const SETTINGS_UPDATE_UP_TO_DATE_LABEL = 'Up to date'

export const SETTINGS_UPDATE_READY_LABEL = 'Update ready — Restart to apply'

export const UPDATE_CHECK_NOT_AVAILABLE_REASON = {
  UPDATE_REJECTED_BY_SELECTION_POLICY: 'updateRejectedBySelectionPolicy',
} as const

export function formatShortUpdateId(updateId: string | undefined): string {
  if (updateId === undefined || updateId.length === 0) {
    return '—'
  }
  return updateId.slice(0, 8)
}

export function formatUpdateBundleLabel(isEmbeddedLaunch: boolean | undefined): string {
  if (isEmbeddedLaunch === undefined) {
    return '—'
  }
  return isEmbeddedLaunch ? 'Embedded' : 'Downloaded'
}

export function formatRuntimeVersionLabel(runtimeVersion: string | undefined): string {
  return runtimeVersion ?? '—'
}

export function formatUpdateChannelLabel(channel: string | undefined): string {
  return channel ?? '—'
}

export function aboutUpdateRows(running: CurrentlyRunningUpdate | null): {
  runtimeVersion: string
  channel: string
  updateId: string
  bundle: string
} {
  if (running === null) {
    return {
      runtimeVersion: '—',
      channel: '—',
      updateId: '—',
      bundle: '—',
    }
  }
  return {
    runtimeVersion: formatRuntimeVersionLabel(running.runtimeVersion),
    channel: formatUpdateChannelLabel(running.channel),
    updateId: formatShortUpdateId(running.updateId),
    bundle: formatUpdateBundleLabel(running.isEmbeddedLaunch),
  }
}
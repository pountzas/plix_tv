import { useCallback, useMemo, useState } from 'react'
import { runtimeUpdatesClient } from '../updates/runtimeUpdatesClient'
import type { UpdatesClient } from '../updates/updatesClient'
import { runSettingsAppUpdateCheck } from './settingsAppUpdateCheck'
import {
  SETTINGS_UPDATE_DISABLED_MESSAGE,
  SETTINGS_UPDATE_NEEDS_APK_MESSAGE,
  SETTINGS_UPDATE_READY_LABEL,
  SETTINGS_UPDATE_UP_TO_DATE_LABEL,
  aboutUpdateRows,
} from './settingsUpdateCopy'

export type SettingsUpdateUiState = {
  updatesEnabled: boolean
  aboutRows: ReturnType<typeof aboutUpdateRows>
  updateCheckBusy: boolean
  updateCheckDisabled: boolean
  statusLine: string | null
  errorLine: string | null
  showRestart: boolean
  runUpdateCheck: () => Promise<void>
  applyRestart: () => Promise<void>
}

export function useSettingsAppUpdates(
  updatesClient: UpdatesClient = runtimeUpdatesClient,
): SettingsUpdateUiState {
  const running = updatesClient.currentlyRunning()
  const updatesEnabled = running !== null
  const aboutRows = useMemo(() => aboutUpdateRows(running), [running])
  const [updateCheckBusy, setUpdateCheckBusy] = useState(false)
  const [statusLine, setStatusLine] = useState<string | null>(
    updatesEnabled ? null : SETTINGS_UPDATE_DISABLED_MESSAGE,
  )
  const [errorLine, setErrorLine] = useState<string | null>(null)
  const [showRestart, setShowRestart] = useState(false)

  const runUpdateCheck = useCallback(async () => {
    if (!updatesEnabled || updateCheckBusy) {
      return
    }
    setUpdateCheckBusy(true)
    setStatusLine('Checking…')
    setErrorLine(null)
    setShowRestart(false)
    try {
      const result = await runSettingsAppUpdateCheck({
        checkForUpdate: () => updatesClient.checkForUpdate(),
        fetchUpdate: () => updatesClient.fetchUpdate(),
      })
      if (result.status === 'up-to-date') {
        setStatusLine(SETTINGS_UPDATE_UP_TO_DATE_LABEL)
      } else if (result.status === 'ready-to-restart') {
        setStatusLine(SETTINGS_UPDATE_READY_LABEL)
        setShowRestart(true)
      } else if (result.status === 'needs-new-apk') {
        setStatusLine(null)
        setErrorLine(SETTINGS_UPDATE_NEEDS_APK_MESSAGE)
      } else {
        setStatusLine(null)
        setErrorLine(result.message)
      }
    } finally {
      setUpdateCheckBusy(false)
    }
  }, [updateCheckBusy, updatesClient, updatesEnabled])

  const applyRestart = useCallback(async () => {
    if (!updatesEnabled || updateCheckBusy) {
      return
    }
    await updatesClient.reload()
  }, [updateCheckBusy, updatesClient, updatesEnabled])

  return {
    updatesEnabled,
    aboutRows,
    updateCheckBusy,
    updateCheckDisabled: !updatesEnabled || updateCheckBusy,
    statusLine,
    errorLine,
    showRestart,
    runUpdateCheck,
    applyRestart,
  }
}
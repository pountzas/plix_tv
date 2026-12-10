import { useMemo, useState } from 'react'
import { createClient } from '../api/client'
import type { PlixClient } from '../api/types'
import type { KeyValueStore } from '../pairing/pairingStore'
import type { UpdatesClient } from '../updates/updatesClient'
import { runtimeUpdatesClient } from '../updates/runtimeUpdatesClient'
import { useSettingsAppUpdates } from './useSettingsAppUpdates'
import { useSettingsPairingBootstrap } from './useSettingsPairingBootstrap'
import { useSettingsServerStatus } from './useSettingsServerStatus'
import { useSettingsUnpair } from './useSettingsUnpair'

export function useSettingsScreenState(input: {
  onNeedPair: () => void
  store?: KeyValueStore
  updatesClient?: UpdatesClient
}) {
  const bootstrap = useSettingsPairingBootstrap(input)
  const [licensesOpen, setLicensesOpen] = useState(false)

  const client = useMemo((): PlixClient | null => {
    if (bootstrap.pairing === null) {
      return null
    }
    return createClient({
      baseUrl: bootstrap.pairing.baseUrl,
      token: bootstrap.pairing.token,
      certSha256: bootstrap.pairing.certSha256,
    })
  }, [bootstrap.pairing])

  const server = useSettingsServerStatus(client)
  const unpair = useSettingsUnpair(
    bootstrap.pairing,
    client,
    bootstrap.kvStore,
    input.onNeedPair,
  )
  const appUpdates = useSettingsAppUpdates(input.updatesClient ?? runtimeUpdatesClient)
  return {
    client,
    ready: bootstrap.ready,
    pairing: bootstrap.pairing,
    prefs: bootstrap.prefs,
    kvStore: bootstrap.kvStore,
    serverInfo: server.serverInfo,
    serverConnected: server.serverConnected,
    connectionLine: server.connectionLine,
    checkBusy: server.checkBusy,
    checkError: server.checkError,
    unpairBusy: unpair.unpairBusy,
    unpairUi: unpair.unpairUi,
    licensesOpen,
    setLicensesOpen,
    healthSnapshot: server.healthSnapshot,
    runConnectionCheck: server.runConnectionCheck,
    onUnpair: unpair.onUnpair,
    onForgetLocally: unpair.onForgetLocally,
    cycleSubtitleMode: bootstrap.cycleSubtitleMode,
    ...appUpdates,
  }
}
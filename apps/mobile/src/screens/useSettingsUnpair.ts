import { useCallback, useState } from 'react'
import type { PlixClient } from '../api/types'
import {
  forgetLocalPairing,
  unpairFromServer,
  UnpairServerError,
  type KeyValueStore,
  type PairingState,
} from '../pairing/pairingStore'

export function useSettingsUnpair(
  pairing: Exclude<PairingState, null> | null,
  client: PlixClient | null,
  kvStore: KeyValueStore,
  onNeedPair: () => void,
) {
  const [unpairBusy, setUnpairBusy] = useState(false)
  const [unpairServerError, setUnpairServerError] = useState(false)

  const onUnpair = useCallback(async () => {
    if (pairing === null || client === null) {
      return
    }
    setUnpairBusy(true)
    setUnpairServerError(false)
    try {
      await unpairFromServer({
        deviceId: pairing.deviceId,
        deleteDevice: (deviceId) => client.deleteDevice(deviceId),
        store: kvStore,
      })
      onNeedPair()
    } catch (error) {
      if (error instanceof UnpairServerError) {
        setUnpairServerError(true)
      }
    } finally {
      setUnpairBusy(false)
    }
  }, [client, kvStore, onNeedPair, pairing])

  const onForgetLocally = useCallback(async () => {
    setUnpairBusy(true)
    try {
      await forgetLocalPairing(kvStore)
      onNeedPair()
    } finally {
      setUnpairBusy(false)
      setUnpairServerError(false)
    }
  }, [kvStore, onNeedPair])

  return { unpairBusy, unpairServerError, onUnpair, onForgetLocally }
}
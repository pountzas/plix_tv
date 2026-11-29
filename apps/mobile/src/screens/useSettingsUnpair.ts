import { useCallback, useState } from 'react'
import type { PlixClient } from '../api/types'
import {
  forgetLocalPairing,
  unpairFromServer,
  UnpairServerError,
  type KeyValueStore,
  type PairingState,
} from '../pairing/pairingStore'

export function useSettingsUnpair(input: {
  pairing: Exclude<PairingState, null> | null
  client: PlixClient | null
  kvStore: KeyValueStore
  onNeedPair: () => void
}) {
  const [unpairBusy, setUnpairBusy] = useState(false)
  const [unpairServerError, setUnpairServerError] = useState(false)

  const onUnpair = useCallback(async () => {
    if (input.pairing === null || input.client === null) {
      return
    }
    setUnpairBusy(true)
    setUnpairServerError(false)
    try {
      await unpairFromServer({
        deviceId: input.pairing.deviceId,
        deleteDevice: (deviceId) => input.client!.deleteDevice(deviceId),
        store: input.kvStore,
      })
      input.onNeedPair()
    } catch (error) {
      if (error instanceof UnpairServerError) {
        setUnpairServerError(true)
      }
    } finally {
      setUnpairBusy(false)
    }
  }, [input.client, input.kvStore, input.onNeedPair, input.pairing])

  const onForgetLocally = useCallback(async () => {
    setUnpairBusy(true)
    try {
      await forgetLocalPairing(input.kvStore)
      input.onNeedPair()
    } finally {
      setUnpairBusy(false)
      setUnpairServerError(false)
    }
  }, [input.kvStore, input.onNeedPair])

  return { unpairBusy, unpairServerError, onUnpair, onForgetLocally }
}
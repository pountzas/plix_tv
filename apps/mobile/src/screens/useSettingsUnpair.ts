import { useCallback, useState } from 'react'
import type { PlixClient } from '../api/types'
import {
  forgetLocalPairing,
  unpairFromServer,
  UnpairServerError,
  type KeyValueStore,
  type PairingState,
} from '../pairing/pairingStore'
import {
  UNPAIR_GENERIC_FAILURE,
  unpairServerFailureMessage,
} from './settingsUnpairCopy'

export type UnpairUiState =
  | { kind: 'idle' }
  | { kind: 'server'; message: string }
  | { kind: 'unknown'; message: string }

export function useSettingsUnpair(
  pairing: Exclude<PairingState, null> | null,
  client: PlixClient | null,
  kvStore: KeyValueStore,
  onNeedPair: () => void,
) {
  const [unpairBusy, setUnpairBusy] = useState(false)
  const [unpairUi, setUnpairUi] = useState<UnpairUiState>({ kind: 'idle' })

  const onUnpair = useCallback(async () => {
    if (pairing === null || client === null) {
      return
    }
    setUnpairBusy(true)
    setUnpairUi({ kind: 'idle' })
    try {
      await unpairFromServer({
        deviceId: pairing.deviceId,
        deleteDevice: (deviceId) => client.deleteDevice(deviceId),
        store: kvStore,
      })
      onNeedPair()
    } catch (error) {
      if (error instanceof UnpairServerError) {
        setUnpairUi({
          kind: 'server',
          message: unpairServerFailureMessage(error),
        })
      } else {
        setUnpairUi({ kind: 'unknown', message: UNPAIR_GENERIC_FAILURE })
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
      setUnpairUi({ kind: 'idle' })
    }
  }, [kvStore, onNeedPair])

  return { unpairBusy, unpairUi, onUnpair, onForgetLocally }
}
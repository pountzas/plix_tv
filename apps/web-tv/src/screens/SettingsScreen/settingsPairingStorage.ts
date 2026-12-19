import { clearStoredPairingSession } from '../../pairing/storedPairingSession'
import { forgetLanProxySession } from '../../platform/lanProxyEnsure'
import { PLIX_STORAGE_KEYS } from '../../platform/storageKeys'
import type { PlatformStorage } from '../../platform/types'

export function readPairingDeviceId(storage: PlatformStorage): string {
  return storage.getItem(PLIX_STORAGE_KEYS.pairingDeviceId)?.trim() ?? ''
}

export function clearLocalPairing(storage: PlatformStorage): void {
  clearStoredPairingSession(storage)
  forgetLanProxySession(storage)
}
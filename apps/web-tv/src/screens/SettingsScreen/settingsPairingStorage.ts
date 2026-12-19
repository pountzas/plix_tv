import { forgetLanProxySession } from '../../platform/lanProxyEnsure'
import { PLIX_STORAGE_KEYS } from '../../platform/storageKeys'
import type { PlatformStorage } from '../../platform/types'

/** Matches pairingDeviceId on feat/210-web-tv-pair (#383); written at pair time. */
export const PLIX_PAIRING_DEVICE_ID_KEY = 'plix.pairing.deviceId'

export function readPairingDeviceId(storage: PlatformStorage): string {
  return storage.getItem(PLIX_PAIRING_DEVICE_ID_KEY)?.trim() ?? ''
}

export function clearLocalPairing(storage: PlatformStorage): void {
  storage.removeItem(PLIX_STORAGE_KEYS.pairingBaseUrl)
  storage.removeItem(PLIX_STORAGE_KEYS.pairingToken)
  storage.removeItem(PLIX_PAIRING_DEVICE_ID_KEY)
  storage.removeItem(PLIX_STORAGE_KEYS.pairingCertSha256)
  storage.removeItem(PLIX_STORAGE_KEYS.legacyLanProxyBaseUrl)
  forgetLanProxySession(storage)
}
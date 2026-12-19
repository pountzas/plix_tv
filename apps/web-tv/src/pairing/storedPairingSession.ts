import { loadStoredCertPin } from '../platform/pairingCertPin'
import { PLIX_STORAGE_KEYS } from '../platform/storageKeys'
import type { PlatformStorage } from '../platform/types'

export type StoredPairingSession = {
  baseUrl: string
  token: string
  deviceId: string
  certSha256: string
}

export function readStoredPairingSession(
  storage: PlatformStorage,
): StoredPairingSession | null {
  const baseUrl = storage.getItem(PLIX_STORAGE_KEYS.pairingBaseUrl)?.trim() ?? ''
  const token = storage.getItem(PLIX_STORAGE_KEYS.pairingToken)?.trim() ?? ''
  const deviceId = storage.getItem(PLIX_STORAGE_KEYS.pairingDeviceId)?.trim() ?? ''
  let certSha256: string | null
  try {
    certSha256 = loadStoredCertPin(storage)
  } catch {
    clearStoredPairingSession(storage)
    return null
  }
  if (baseUrl.length === 0 || token.length === 0 || deviceId.length === 0 || certSha256 === null) {
    return null
  }
  return { baseUrl, token, deviceId, certSha256 }
}

export function saveStoredPairingSession(
  storage: PlatformStorage,
  session: Pick<StoredPairingSession, 'baseUrl' | 'token' | 'deviceId'>,
): void {
  storage.setItem(PLIX_STORAGE_KEYS.pairingBaseUrl, session.baseUrl)
  storage.setItem(PLIX_STORAGE_KEYS.pairingToken, session.token)
  storage.setItem(PLIX_STORAGE_KEYS.pairingDeviceId, session.deviceId)
}

export function clearStoredPairingSession(storage: PlatformStorage): void {
  storage.removeItem(PLIX_STORAGE_KEYS.pairingBaseUrl)
  storage.removeItem(PLIX_STORAGE_KEYS.pairingToken)
  storage.removeItem(PLIX_STORAGE_KEYS.pairingDeviceId)
  storage.removeItem(PLIX_STORAGE_KEYS.pairingCertSha256)
  storage.removeItem(PLIX_STORAGE_KEYS.legacyLanProxyBaseUrl)
}
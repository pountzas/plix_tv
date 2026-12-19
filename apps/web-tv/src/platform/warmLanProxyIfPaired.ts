import { ensureLanProxyForPairing, type LanProxyHost } from './lanProxyEnsure'
import { loadStoredCertPin } from './pairingCertPin'
import { PLIX_STORAGE_KEYS } from './storageKeys'
import type { PlatformStorage } from './types'

/** Best-effort proxy start after pairing restore so openMedia works before the first fetch. */
export function warmLanProxyIfPaired(
  storage: PlatformStorage,
  host: LanProxyHost,
): void {
  const upstream = storage.getItem(PLIX_STORAGE_KEYS.pairingBaseUrl)
  const pin = loadStoredCertPin(storage)
  if (!upstream || !pin) {
    return
  }
  void ensureLanProxyForPairing(storage, host).catch(() => {
    // Pairing screen or native bridge will surface errors on first LAN call.
  })
}
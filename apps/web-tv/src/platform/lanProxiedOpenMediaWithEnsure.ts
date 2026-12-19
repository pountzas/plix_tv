import { isLanHttpsTarget, rewriteUrlForLanProxy } from './lanProxyUrls'
import {
  ensureLanProxyForPairing,
  readLanProxyBaseUrl,
  type LanProxyHost,
} from './lanProxyEnsure'
import { PLIX_STORAGE_KEYS } from './storageKeys'
import type { PlatformStorage } from './types'

function needsLanProxy(storage: PlatformStorage, url: string): boolean {
  const pairingBase = storage.getItem(PLIX_STORAGE_KEYS.pairingBaseUrl)
  if (!pairingBase) {
    return false
  }
  return isLanHttpsTarget(url, pairingBase)
}

function openLanMediaOrThrow(
  storage: PlatformStorage,
  openImpl: (url: string) => void,
  url: string,
): void {
  const proxyBase = readLanProxyBaseUrl()
  const pairingBase = storage.getItem(PLIX_STORAGE_KEYS.pairingBaseUrl)
  if (!proxyBase || !pairingBase || !isLanHttpsTarget(url, pairingBase)) {
    throw new Error('LAN proxy unavailable for media playback')
  }
  openImpl(rewriteUrlForLanProxy(proxyBase, url))
}

export function createLanProxiedOpenMediaWithEnsure(
  storage: PlatformStorage,
  openImpl: (url: string) => void,
  host: LanProxyHost,
): (url: string) => void {
  let queue: Promise<void> = Promise.resolve()

  return (url) => {
    queue = queue
      .then(async () => {
        if (needsLanProxy(storage, url)) {
          await ensureLanProxyForPairing(storage, host)
          openLanMediaOrThrow(storage, openImpl, url)
          return
        }
        openImpl(url)
      })
      .catch(() => {
        // Per-call failure must not poison later openMedia invocations.
      })
    void queue
  }
}
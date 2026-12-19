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

export function createLanProxiedOpenMediaWithEnsure(
  storage: PlatformStorage,
  openImpl: (url: string) => void,
  host: LanProxyHost,
): (url: string) => void {
  let queue: Promise<void> = Promise.resolve()

  const openRewritten = (url: string) => {
    const proxyBase = readLanProxyBaseUrl()
    const pairingBase = storage.getItem(PLIX_STORAGE_KEYS.pairingBaseUrl)
    if (proxyBase && pairingBase && isLanHttpsTarget(url, pairingBase)) {
      openImpl(rewriteUrlForLanProxy(proxyBase, url))
      return
    }
  }

  return (url) => {
    queue = queue.then(async () => {
      if (needsLanProxy(storage, url)) {
        await ensureLanProxyForPairing(storage, host)
        openRewritten(url)
        return
      }
      openImpl(url)
    })
    void queue
  }
}
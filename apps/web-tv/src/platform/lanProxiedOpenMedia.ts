import { isLanHttpsTarget, rewriteUrlForLanProxy } from './lanProxyUrls'
import { PLIX_STORAGE_KEYS } from './storageKeys'
import type { PlatformStorage } from './types'

export function createLanProxiedOpenMedia(
  storage: PlatformStorage,
  openImpl: (url: string) => void,
): (url: string) => void {
  return (url) => {
    const proxyBase = storage.getItem(PLIX_STORAGE_KEYS.lanProxyBaseUrl)
    const pairingBase = storage.getItem(PLIX_STORAGE_KEYS.pairingBaseUrl)
    if (proxyBase && pairingBase && isLanHttpsTarget(url, pairingBase)) {
      openImpl(rewriteUrlForLanProxy(proxyBase, url))
      return
    }
    openImpl(url)
  }
}
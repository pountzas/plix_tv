import { isLanHttpsTarget, rewriteUrlForLanProxy } from './lanProxyUrls'
import { PLIX_STORAGE_KEYS } from './storageKeys'
import type { PlatformStorage, SecureFetchInit } from './types'

export function createLanProxiedFetch(
  storage: PlatformStorage,
  fetchImpl: typeof fetch,
): (init: SecureFetchInit) => Promise<Response> {
  return async (init) => {
    const proxyBase = storage.getItem(PLIX_STORAGE_KEYS.lanProxyBaseUrl)
    const pairingBase = storage.getItem(PLIX_STORAGE_KEYS.pairingBaseUrl)
    let url = init.url
    if (
      proxyBase &&
      pairingBase &&
      isLanHttpsTarget(url, pairingBase)
    ) {
      url = rewriteUrlForLanProxy(proxyBase, url)
    }
    const { url: _ignored, ...rest } = init
    return fetchImpl(url, rest)
  }
}
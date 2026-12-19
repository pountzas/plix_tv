import { readLanProxyBaseUrl } from '../platform/lanProxyEnsure'
import { isLanHttpsTarget, rewriteUrlForLanProxy } from '../platform/lanProxyUrls'
import { PLIX_STORAGE_KEYS } from '../platform/storageKeys'
import type { PlatformStorage } from '../platform/types'

export function rewriteLanProxiedUrl(
  storage: PlatformStorage,
  url: string,
): string {
  const pairingBase = storage.getItem(PLIX_STORAGE_KEYS.pairingBaseUrl)
  if (!pairingBase || !isLanHttpsTarget(url, pairingBase)) {
    return url
  }
  const proxyBase = readLanProxyBaseUrl()
  if (!proxyBase) {
    return url
  }
  return rewriteUrlForLanProxy(proxyBase, url)
}

export function resolveStreamSrcForVideo(
  storage: PlatformStorage,
  streamUrl: string,
): string {
  return rewriteLanProxiedUrl(storage, streamUrl)
}
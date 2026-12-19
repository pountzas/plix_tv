import { readLanProxyBaseUrl } from '../platform/lanProxyEnsure'
import { isLanHttpsTarget, rewriteUrlForLanProxy } from '../platform/lanProxyUrls'
import { PLIX_STORAGE_KEYS } from '../platform/storageKeys'
import type { PlixPlatform } from '../platform/types'

export function resolveStreamSrcForVideo(
  platform: PlixPlatform,
  streamUrl: string,
): string {
  const pairingBase = platform.storage.getItem(PLIX_STORAGE_KEYS.pairingBaseUrl)
  if (!pairingBase || !isLanHttpsTarget(streamUrl, pairingBase)) {
    return streamUrl
  }
  platform.openMedia(streamUrl)
  const proxyBase = readLanProxyBaseUrl()
  if (!proxyBase) {
    return streamUrl
  }
  return rewriteUrlForLanProxy(proxyBase, streamUrl)
}
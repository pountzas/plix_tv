import { isLanHttpsTarget } from './lanProxyUrls'
import { ensureLanProxyForPairing, type LanProxyHost } from './lanProxyEnsure'
import { createLanProxiedFetch } from './lanProxiedFetch'
import { PLIX_STORAGE_KEYS } from './storageKeys'
import type { PlatformStorage, SecureFetchInit } from './types'

function needsLanProxy(storage: PlatformStorage, url: string): boolean {
  const pairingBase = storage.getItem(PLIX_STORAGE_KEYS.pairingBaseUrl)
  if (!pairingBase) {
    return false
  }
  return isLanHttpsTarget(url, pairingBase)
}

export function createLanProxiedFetchWithEnsure(
  storage: PlatformStorage,
  fetchImpl: typeof fetch,
  host: LanProxyHost,
): (init: SecureFetchInit) => Promise<Response> {
  const proxied = createLanProxiedFetch(storage, fetchImpl)
  return async (init) => {
    if (needsLanProxy(storage, init.url)) {
      await ensureLanProxyForPairing(storage, host)
    }
    return proxied(init)
  }
}
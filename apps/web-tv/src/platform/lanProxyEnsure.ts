import { stripTrailingSlash } from './lanProxyUrls'
import {
  clearActiveLanProxyBaseUrl,
  lanProxyCacheKey,
  readActiveLanProxyBaseUrl,
  readActiveLanProxyCacheKey,
  writeActiveLanProxyBaseUrl,
} from './lanProxyMemoryCache'
import { loadStoredCertPin } from './pairingCertPin'
import { PLIX_STORAGE_KEYS } from './storageKeys'
import type { PlatformStorage } from './types'

export type LanProxyStartOptions = {
  upstreamBaseUrl: string
  certSha256: string
}

export type LanProxyHost = {
  ensureProxy: (options: LanProxyStartOptions) => Promise<{ proxyBaseUrl: string }>
}

/** Drop ephemeral loopback proxy state (e.g. unpair or pairing rotation). */
export function forgetLanProxySession(storage: PlatformStorage): void {
  clearActiveLanProxyBaseUrl()
  storage.removeItem(PLIX_STORAGE_KEYS.legacyLanProxyBaseUrl)
}

export async function ensureLanProxyForPairing(
  storage: PlatformStorage,
  host: LanProxyHost,
): Promise<string> {
  const upstream = storage.getItem(PLIX_STORAGE_KEYS.pairingBaseUrl)
  const pin = loadStoredCertPin(storage)
  if (!upstream || !pin) {
    throw new Error('pairing baseUrl and certSha256 required before LAN proxy')
  }
  const upstreamNormalized = stripTrailingSlash(upstream)
  const key = lanProxyCacheKey(upstreamNormalized, pin)
  const cached = readActiveLanProxyBaseUrl()
  if (cached && readActiveLanProxyCacheKey() === key) {
    return cached
  }
  clearActiveLanProxyBaseUrl()
  const started = await host.ensureProxy({
    upstreamBaseUrl: upstreamNormalized,
    certSha256: pin,
  })
  writeActiveLanProxyBaseUrl(upstreamNormalized, pin, started.proxyBaseUrl)
  const proxyBaseUrl = readActiveLanProxyBaseUrl()
  if (!proxyBaseUrl) {
    throw new Error('LAN proxy missing after ensure')
  }
  return proxyBaseUrl
}

export { readActiveLanProxyBaseUrl as readLanProxyBaseUrl }
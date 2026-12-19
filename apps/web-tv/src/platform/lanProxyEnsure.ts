import { stripTrailingSlash } from './lanProxyUrls'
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

export function readLanProxyBaseUrl(storage: PlatformStorage): string | null {
  const raw = storage.getItem(PLIX_STORAGE_KEYS.lanProxyBaseUrl)
  if (raw === null || raw.trim() === '') {
    return null
  }
  return stripTrailingSlash(raw.trim())
}

export function writeLanProxyBaseUrl(
  storage: PlatformStorage,
  proxyBaseUrl: string,
): void {
  storage.setItem(PLIX_STORAGE_KEYS.lanProxyBaseUrl, stripTrailingSlash(proxyBaseUrl))
}

export async function ensureLanProxyForPairing(
  storage: PlatformStorage,
  host: LanProxyHost,
): Promise<string> {
  const existing = readLanProxyBaseUrl(storage)
  if (existing) {
    return existing
  }
  const upstream = storage.getItem(PLIX_STORAGE_KEYS.pairingBaseUrl)
  const pin = loadStoredCertPin(storage)
  if (!upstream || !pin) {
    throw new Error('pairing baseUrl and certSha256 required before LAN proxy')
  }
  const started = await host.ensureProxy({
    upstreamBaseUrl: stripTrailingSlash(upstream),
    certSha256: pin,
  })
  writeLanProxyBaseUrl(storage, started.proxyBaseUrl)
  return started.proxyBaseUrl
}
import { stripTrailingSlash } from './lanProxyUrls'
import { normalizeCertSha256 } from './certPin'

export type LanProxyMemoryEntry = {
  cacheKey: string
  proxyBaseUrl: string
}

let activeEntry: LanProxyMemoryEntry | null = null

export function lanProxyCacheKey(upstreamBaseUrl: string, certSha256: string): string {
  return `${stripTrailingSlash(upstreamBaseUrl)}\u0000${normalizeCertSha256(certSha256)}`
}

export function readActiveLanProxyBaseUrl(): string | null {
  return activeEntry?.proxyBaseUrl ?? null
}

export function readActiveLanProxyCacheKey(): string | null {
  return activeEntry?.cacheKey ?? null
}

export function writeActiveLanProxyBaseUrl(
  upstreamBaseUrl: string,
  certSha256: string,
  proxyBaseUrl: string,
): void {
  activeEntry = {
    cacheKey: lanProxyCacheKey(upstreamBaseUrl, certSha256),
    proxyBaseUrl: stripTrailingSlash(proxyBaseUrl),
  }
}

export function clearActiveLanProxyBaseUrl(): void {
  activeEntry = null
}

/** Vitest-only reset between cases. */
export function resetLanProxyMemoryCacheForTests(): void {
  activeEntry = null
}
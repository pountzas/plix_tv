import { requireOptionalNativeModule } from 'expo-modules-core'

export type PinnedFetchOptions = {
  method?: string
  headers?: Record<string, string>
  body?: string | null
  certSha256?: string | null
  trustOnFirstUse?: boolean
}

export type PinnedFetchResult = {
  status: number
  body: string
  peerCertSha256: string | null
}

const PlixPinnedHttp = requireOptionalNativeModule<{
  fetchAsync(
    url: string,
    options: PinnedFetchOptions,
  ): Promise<PinnedFetchResult>
  playbackLocalUrlAsync(
    url: string,
    headers: Record<string, string>,
    certSha256: string | null,
  ): Promise<string>
}>('PlixPinnedHttp')

export function isPinnedHttpAvailable(): boolean {
  return PlixPinnedHttp !== null
}

export async function pinnedFetch(
  url: string,
  options: PinnedFetchOptions = {},
): Promise<PinnedFetchResult> {
  if (PlixPinnedHttp === null) {
    throw new Error('PlixPinnedHttp native module is not available')
  }
  return PlixPinnedHttp.fetchAsync(url, options)
}

export async function pinnedPlaybackLocalUrl(
  url: string,
  headers: Record<string, string>,
  certSha256: string | null,
): Promise<string> {
  if (PlixPinnedHttp === null) {
    throw new Error('PlixPinnedHttp native module is not available')
  }
  return PlixPinnedHttp.playbackLocalUrlAsync(url, headers, certSha256)
}
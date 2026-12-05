import type { PinnedFetchOptions, PinnedFetchResult } from '../../modules/plix-pinned-http/src/index'

export async function pinnedFetch(
  _url: string,
  options: PinnedFetchOptions = {},
): Promise<PinnedFetchResult> {
  return {
    status: 200,
    body: '{}',
    peerCertSha256: options.certSha256 ?? 'a'.repeat(64),
  }
}

export async function pinnedPlaybackLocalUrl(url: string): Promise<string> {
  return url
}

export function isPinnedHttpAvailable(): boolean {
  return true
}
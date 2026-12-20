import type { PinnedFetchOptions, PinnedFetchResult } from '../../modules/plix-pinned-http/src/index'

export function pinnedFetch(
  _url: string,
  options: PinnedFetchOptions = {},
): Promise<PinnedFetchResult> {
  return Promise.resolve({
    status: 200,
    body: '{}',
    peerCertSha256: options.certSha256 ?? 'a'.repeat(64),
  })
}

export function pinnedPlaybackLocalUrl(url: string): Promise<string> {
  return Promise.resolve(url)
}

export function isPinnedHttpAvailable(): boolean {
  return true
}
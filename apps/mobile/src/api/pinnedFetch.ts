export function rejectUnpinnedHttps(
  url: string,
  pinnedCertSha256: string | null,
): void {
  if (!url.startsWith('https://')) {
    return
  }
  if (pinnedCertSha256 === null || pinnedCertSha256.trim() === '') {
    throw new Error('unpinned certificate rejected')
  }
}

export function createPinnedFetch(
  pinnedCertSha256: string | null,
  getPeerCertSha256: (url: string) => Promise<string | null>,
  baseFetch: typeof fetch = fetch,
): typeof fetch {
  return async (input, init) => {
    const url = typeof input === 'string' ? input : input.url
    rejectUnpinnedHttps(url, pinnedCertSha256)
    if (url.startsWith('https://')) {
      const peer = await getPeerCertSha256(url)
      const expected = pinnedCertSha256?.trim().toLowerCase() ?? ''
      const got = peer?.trim().toLowerCase() ?? ''
      if (got !== expected) {
        throw new Error('certificate pin mismatch')
      }
    }
    return baseFetch(input, init)
  }
}
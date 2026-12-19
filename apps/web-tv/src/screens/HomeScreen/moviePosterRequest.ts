export type MoviePosterRequest = {
  url: string
  authorization: string
}

export function posterRequestKey(request: MoviePosterRequest | null): string {
  if (request == null) {
    return ''
  }
  return `${request.url}|${request.authorization}`
}

export function buildPosterFetchUrl(
  posterUrl: string,
  baseUrl: string,
): string {
  const base = baseUrl.replace(/\/$/, '')
  let path = posterUrl.startsWith('/') ? posterUrl : `/${posterUrl}`
  const match = /^\/images\/(.+)$/.exec(path)
  if (match) {
    const rawId = match[1]
    let decoded = rawId
    try {
      decoded = decodeURIComponent(rawId)
    } catch {
      decoded = rawId
    }
    path = `/images/${encodeURIComponent(decoded)}`
  }
  return `${base}${path}`
}

export function moviePosterRequest(
  posterUrl: string | null | undefined,
  baseUrl: string,
  token: string,
): MoviePosterRequest | null {
  if (posterUrl == null || posterUrl.trim().length === 0 || token.trim().length === 0) {
    return null
  }
  return {
    url: buildPosterFetchUrl(posterUrl, baseUrl),
    authorization: `Bearer ${token.trim()}`,
  }
}
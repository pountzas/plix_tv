import { stripTrailingSlash } from '../platform/lanProxyUrls'
import { buildMediaProgressBody, buildSessionPositionBody } from './progressReport'

export async function putSessionPosition(
  fetchImpl: typeof fetch,
  baseUrl: string,
  sessionId: string,
  positionMs: number,
): Promise<'ok' | 'gone' | 'error'> {
  const response = await fetchImpl(
    `${stripTrailingSlash(baseUrl)}/api/playback/${encodeURIComponent(sessionId)}/position`,
    {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: buildSessionPositionBody(positionMs),
    },
  )
  if (response.status === 404) {
    return 'gone'
  }
  if (!response.ok) {
    return 'error'
  }
  return 'ok'
}

export async function putMediaProgress(
  fetchImpl: typeof fetch,
  baseUrl: string,
  mediaId: string,
  positionMs: number,
  durationMs: number | null,
): Promise<void> {
  const payload =
    durationMs != null && durationMs > 0
      ? { positionMs, durationMs }
      : { positionMs }
  const response = await fetchImpl(
    `${stripTrailingSlash(baseUrl)}/api/progress/${encodeURIComponent(mediaId)}`,
    {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: buildMediaProgressBody(payload),
    },
  )
  if (!response.ok) {
    throw new Error(`progress HTTP ${response.status}`)
  }
}
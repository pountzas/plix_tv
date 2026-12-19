import { stripTrailingSlash } from '../platform/lanProxyUrls'

export type MediaAccessTicket = {
  ticket: string
  expiresAt: string
}

export async function issueMediaAccessTicket(
  fetchImpl: typeof fetch,
  baseUrl: string,
): Promise<MediaAccessTicket> {
  const response = await fetchImpl(`${stripTrailingSlash(baseUrl)}/api/media-access`, {
    method: 'POST',
  })
  if (!response.ok) {
    throw new Error(`media-access HTTP ${response.status}`)
  }
  const data: unknown = await response.json()
  if (
    typeof data !== 'object' ||
    data === null ||
    typeof (data as MediaAccessTicket).ticket !== 'string'
  ) {
    throw new Error('media-access invalid response')
  }
  return data as MediaAccessTicket
}
function joinUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/$/, '')}${path}`
}

export async function putPlaybackProgress(
  baseUrl: string,
  mediaId: string,
  positionMs: number,
  durationMs?: number | null,
): Promise<void> {
  const body: { positionMs: number; durationMs?: number } = { positionMs }
  if (durationMs != null && durationMs > 0) {
    body.durationMs = durationMs
  }
  const response = await fetch(
    joinUrl(baseUrl, `/api/progress/${encodeURIComponent(mediaId)}`),
    {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    },
  )
  if (!response.ok) {
    throw new Error(`putPlaybackProgress failed: ${response.status.toString()}`)
  }
}
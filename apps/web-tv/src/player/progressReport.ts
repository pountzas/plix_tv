export type MediaProgressPayload = {
  positionMs: number
  durationMs?: number
}

export function buildMediaProgressBody(payload: MediaProgressPayload): string {
  const body: Record<string, number> = { positionMs: payload.positionMs }
  if (payload.durationMs != null && payload.durationMs > 0) {
    body.durationMs = payload.durationMs
  }
  return JSON.stringify(body)
}

export function buildSessionPositionBody(positionMs: number): string {
  return JSON.stringify({ positionMs })
}

export const PROGRESS_REPORT_INTERVAL_MS = 5_000
export const SEEK_STEP_MS = 10_000

export function seekByDeltaMs(
  positionMs: number,
  deltaMs: number,
  durationMs: number | null,
): number {
  const upper = durationMs ?? Number.POSITIVE_INFINITY
  return Math.max(0, Math.min(upper, positionMs + deltaMs))
}

export function positionFromScrubRatio(ratio: number, durationMs: number): number {
  const clamped = Math.max(0, Math.min(1, ratio))
  return Math.round(clamped * durationMs)
}
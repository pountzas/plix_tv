export const PLAYER_OVERLAY_HIDE_MS = 3_000

export function overlayShouldShow(
  lastActivityMs: number,
  nowMs: number,
  hideAfterMs: number = PLAYER_OVERLAY_HIDE_MS,
): boolean {
  return nowMs - lastActivityMs <= hideAfterMs
}
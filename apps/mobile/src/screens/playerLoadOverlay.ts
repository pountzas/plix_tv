/** expo-video `VideoPlayer.status` values used for load UI. */
export type ExpoVideoLoadStatus = 'idle' | 'loading' | 'readyToPlay' | 'error'

/** Stall loading UI after this long without `readyToPlay`. */
export const PLAYER_LOAD_TIMEOUT_MS = 30_000

/**
 * Keep the loading overlay up while the playback session is being created and
 * until the native player reports it is ready (not merely after replaceAsync).
 */
export function showPlayerLoadOverlay(
  sessionPreparing: boolean,
  playerStatus: ExpoVideoLoadStatus,
): boolean {
  if (sessionPreparing) {
    return true
  }
  switch (playerStatus) {
    case 'idle':
    case 'loading':
      return true
    case 'readyToPlay':
    case 'error':
      return false
    default: {
      const _exhaustive: never = playerStatus
      throw new Error(`Unhandled player status: ${String(_exhaustive)}`)
    }
  }
}

export function isPlayerLoadTimedOut(
  sessionPreparing: boolean,
  playerStatus: ExpoVideoLoadStatus,
  elapsedMs: number,
  timeoutMs: number = PLAYER_LOAD_TIMEOUT_MS,
): boolean {
  if (elapsedMs < timeoutMs) {
    return false
  }
  return showPlayerLoadOverlay(sessionPreparing, playerStatus)
}
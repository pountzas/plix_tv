/** expo-video `VideoPlayer.status` values used for load UI. */
export type ExpoVideoLoadStatus = 'idle' | 'loading' | 'readyToPlay' | 'error'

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
      void _exhaustive
      return true
    }
  }
}
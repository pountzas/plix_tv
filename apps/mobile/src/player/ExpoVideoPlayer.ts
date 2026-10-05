import type { MediaPlayer } from './MediaPlayer'

/** Duck-typed subset of expo-video `VideoPlayer` used by the MediaPlayer adapter. */
export type ExpoVideoLike = {
  currentTime: number
  replaceAsync: (
    source: string | { uri: string; headers?: Record<string, string> },
  ) => Promise<void>
  play: () => void
}

export type CreateExpoVideoPlayerOptions = {
  authToken?: string | null
}

export function createExpoVideoPlayer(
  player: ExpoVideoLike,
  opts?: CreateExpoVideoPlayerOptions,
): MediaPlayer {
  return {
    async load(url: string): Promise<void> {
      const token = opts?.authToken
      if (token) {
        await player.replaceAsync({
          uri: url,
          headers: { Authorization: `Bearer ${token}` },
        })
      } else {
        await player.replaceAsync(url)
      }
      player.play()
    },
    getPositionMs(): number {
      return Math.round(player.currentTime * 1000)
    },
  }
}

import type { MediaPlayer } from './MediaPlayer'

/** Duck-typed subset of expo-video `VideoPlayer` used by the MediaPlayer adapter. */
export type ExpoVideoLike = {
  currentTime: number
  replaceAsync: (source: string) => Promise<void>
  play: () => void
}

export function createExpoVideoPlayer(player: ExpoVideoLike): MediaPlayer {
  return {
    async load(url: string): Promise<void> {
      await player.replaceAsync(url)
      player.play()
    },
    getPositionMs(): number {
      return Math.round(player.currentTime * 1000)
    },
  }
}

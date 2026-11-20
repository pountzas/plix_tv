export type MediaPlayer = {
  load: (url: string) => void | Promise<void>
  getPositionMs: () => number
  getDurationMs: () => number
  seekToMs: (positionMs: number) => void
  play: () => void
  pause: () => void
  isPlaying: () => boolean
}
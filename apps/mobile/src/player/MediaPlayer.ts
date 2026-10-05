export type MediaPlayer = {
  load: (url: string) => void | Promise<void>
  getPositionMs?: () => number
}

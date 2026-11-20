import type { PlayerAudioTrack, PlayerSubtitleTrack } from './playerTracks'

export type MediaPlayer = {
  load: (url: string) => void | Promise<void>
  getPositionMs: () => number
  getDurationMs: () => number
  seekToMs: (positionMs: number) => void
  play: () => void
  pause: () => void
  isPlaying: () => boolean
  getAvailableAudioTracks: () => PlayerAudioTrack[]
  getAvailableSubtitleTracks: () => PlayerSubtitleTrack[]
  getSelectedAudioTrack: () => PlayerAudioTrack | null
  getSelectedSubtitleTrack: () => PlayerSubtitleTrack | null
  setAudioTrack: (track: PlayerAudioTrack | null) => void
  setSubtitleTrack: (track: PlayerSubtitleTrack | null) => void
  addTrackChangeListener: (listener: () => void) => () => void
}
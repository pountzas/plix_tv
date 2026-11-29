import type { PlaybackPreferences } from './playbackPreferences'
import type { MediaPlayer } from './MediaPlayer'
import { pickPreferredAudioTrack, pickPreferredSubtitleTrack } from './playerTracks'

export function applyPlaybackTrackPreferences(
  player: MediaPlayer,
  prefs: PlaybackPreferences,
): void {
  const audioTracks = player.getAvailableAudioTracks()
  if (audioTracks.length === 0) {
    return
  }
  const preferredAudio = pickPreferredAudioTrack(audioTracks, prefs.audioLanguage)
  if (preferredAudio !== null) {
    player.setAudioTrack(preferredAudio)
  }

  const subtitleTracks = player.getAvailableSubtitleTracks()
  const preferredSubtitle = pickPreferredSubtitleTrack(
    subtitleTracks,
    prefs.subtitleMode,
    prefs.audioLanguage,
  )
  player.setSubtitleTrack(preferredSubtitle)
}
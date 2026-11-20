import { pinnedPlaybackLocalUrl } from 'plix-pinned-http'
import type { MediaPlayer } from './MediaPlayer'
import type { PhonePlatform } from './phonePlayback'
import type { PlayerAudioTrack, PlayerSubtitleTrack } from './playerTracks'

/** Duck-typed subset of expo-video `VideoPlayer` used by the MediaPlayer adapter. */
export type ExpoVideoLike = {
  currentTime: number
  duration: number
  playing: boolean
  replaceAsync: (
    source: string | { uri: string; headers?: Record<string, string> },
  ) => Promise<void>
  play: () => void
  pause: () => void
  availableAudioTracks?: PlayerAudioTrack[]
  availableSubtitleTracks?: PlayerSubtitleTrack[]
  audioTrack?: PlayerAudioTrack | null
  subtitleTrack?: PlayerSubtitleTrack | null
  addListener?: (
    event:
      | 'audioTrackChange'
      | 'subtitleTrackChange'
      | 'availableAudioTracksChange'
      | 'availableSubtitleTracksChange',
    listener: () => void,
  ) => { remove: () => void }
}

export type CreateExpoVideoPlayerOptions = {
  authToken?: string | null
  platform?: PhonePlatform
  certSha256?: string | null
  baseUrl?: string | null
}

export function phoneStreamLoadSource(
  url: string,
  authToken: string | null | undefined,
  _platform: PhonePlatform,
): string | { uri: string; headers: Record<string, string> } {
  if (authToken) {
    return {
      uri: url,
      headers: { Authorization: `Bearer ${authToken}` },
    }
  }
  return url
}

function copyAudioTrack(track: PlayerAudioTrack | null | undefined): PlayerAudioTrack | null {
  if (track === null || track === undefined) {
    return null
  }
  return { ...track }
}

function copySubtitleTrack(
  track: PlayerSubtitleTrack | null | undefined,
): PlayerSubtitleTrack | null {
  if (track === null || track === undefined) {
    return null
  }
  return { ...track }
}

export function createExpoVideoPlayer(
  player: ExpoVideoLike,
  opts?: CreateExpoVideoPlayerOptions,
): MediaPlayer {
  const platform = opts?.platform ?? 'android'
  return {
    async load(url: string): Promise<void> {
      let playbackUrl = url
      const headers: Record<string, string> = {}
      if (opts?.authToken) {
        headers.Authorization = `Bearer ${opts.authToken}`
      }
      if (url.startsWith('https://') && opts?.certSha256) {
        playbackUrl = await pinnedPlaybackLocalUrl(url, headers, opts.certSha256)
      }
      await player.replaceAsync(
        phoneStreamLoadSource(playbackUrl, opts?.authToken, platform),
      )
      player.play()
    },
    getPositionMs(): number {
      return Math.round(player.currentTime * 1000)
    },
    getDurationMs(): number {
      const seconds = player.duration
      if (!Number.isFinite(seconds) || seconds <= 0) {
        return 0
      }
      return Math.round(seconds * 1000)
    },
    seekToMs(positionMs: number): void {
      player.currentTime = Math.max(0, positionMs / 1000)
    },
    play(): void {
      player.play()
    },
    pause(): void {
      player.pause()
    },
    isPlaying(): boolean {
      return player.playing
    },
    getAvailableAudioTracks(): PlayerAudioTrack[] {
      return [...(player.availableAudioTracks ?? [])]
    },
    getAvailableSubtitleTracks(): PlayerSubtitleTrack[] {
      return [...(player.availableSubtitleTracks ?? [])]
    },
    getSelectedAudioTrack(): PlayerAudioTrack | null {
      return copyAudioTrack(player.audioTrack)
    },
    getSelectedSubtitleTrack(): PlayerSubtitleTrack | null {
      return copySubtitleTrack(player.subtitleTrack)
    },
    setAudioTrack(track: PlayerAudioTrack | null): void {
      player.audioTrack = track === null ? null : { ...track }
    },
    setSubtitleTrack(track: PlayerSubtitleTrack | null): void {
      player.subtitleTrack = track === null ? null : { ...track }
    },
    addTrackChangeListener(listener: () => void): () => void {
      if (player.addListener === undefined) {
        return () => undefined
      }
      const subscriptions = [
        player.addListener('audioTrackChange', listener),
        player.addListener('subtitleTrackChange', listener),
        player.addListener('availableAudioTracksChange', listener),
        player.addListener('availableSubtitleTracksChange', listener),
      ]
      return () => {
        for (const subscription of subscriptions) {
          subscription.remove()
        }
      }
    },
  }
}
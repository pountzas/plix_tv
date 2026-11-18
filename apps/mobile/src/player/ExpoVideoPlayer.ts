import { pinnedPlaybackLocalUrl } from 'plix-pinned-http'
import type { MediaPlayer } from './MediaPlayer'
import type { PhonePlatform } from './phonePlayback'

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
  }
}
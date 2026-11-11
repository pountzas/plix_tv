import type {
  MediaKindDto,
  PlaybackModeDto,
  PlixClient,
} from '../api/types'
import type { MediaPlayer } from './MediaPlayer'

export class PlaybackUnavailableError extends Error {
  readonly reason: string

  constructor(reason: string) {
    super(`Playback unavailable: ${reason}`)
    this.name = 'PlaybackUnavailableError'
    this.reason = reason
  }
}

function resolvePlaybackUrl(baseUrl: string, url: string): string {
  if (url.startsWith('http://') || url.startsWith('https://')) {
    return url
  }
  if (url.startsWith('/')) {
    return `${baseUrl.replace(/\/$/, '')}${url}`
  }
  return url
}

export async function startLocalPlayback(
  client: PlixClient,
  player: MediaPlayer,
  mediaId: string,
  mediaKind: MediaKindDto,
  baseUrl: string,
): Promise<string | null> {
  const session = await client.createPlaybackSession({
    mediaId,
    mediaKind,
    clientCapabilities: {
      video: ['h264'],
      audio: ['aac'],
      containers: ['mp4'],
    },
  })
  const mode: PlaybackModeDto = session.mode

  switch (mode) {
    case 'direct_play': {
      if (session.url === null) {
        throw new PlaybackUnavailableError('missing_url')
      }
      const absoluteUrl = resolvePlaybackUrl(baseUrl, session.url)
      await player.load(absoluteUrl)
      return session.sessionId ?? null
    }
    case 'unavailable':
      throw new PlaybackUnavailableError(session.reason ?? 'unavailable')
    case 'transcode':
    case 'remux': {
      if (session.url === null || session.url.trim() === '') {
        throw new PlaybackUnavailableError('missing_url')
      }
      const absoluteUrl = resolvePlaybackUrl(baseUrl, session.url)
      await player.load(absoluteUrl)
      return session.sessionId ?? null
    }
    default: {
      const _exhaustive: never = mode
      throw new PlaybackUnavailableError(String(_exhaustive))
    }
  }
}

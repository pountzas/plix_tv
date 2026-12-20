import type {
  MediaKindDto,
  PlaybackModeDto,
  PlaybackSessionResponse,
  PlixClient,
} from '../api/types'
import { PlixHttpError } from '../api/types'
import type { MediaPlayer } from './MediaPlayer'
import {
  buildPhonePlaybackSessionRequest,
  resolvePhoneStreamUrl,
} from './phonePlayback'

export type LocalPlaybackResult = {
  sessionId: string | null
  session: PlaybackSessionResponse
}

export type StartLocalPlaybackOptions = {
  resumePositionMs?: number
}

export class PlaybackUnavailableError extends Error {
  readonly reason: string

  constructor(reason: string) {
    super(`Playback unavailable: ${reason}`)
    this.name = 'PlaybackUnavailableError'
    this.reason = reason
  }
}

function resolvePlaybackUrl(baseUrl: string, url: string): string {
  return resolvePhoneStreamUrl(baseUrl, url, 'android')
}

async function loadPlaybackUrl(
  player: MediaPlayer,
  baseUrl: string,
  url: string,
  resumePositionMs?: number,
): Promise<void> {
  const absoluteUrl = resolvePlaybackUrl(baseUrl, url)
  await player.load(absoluteUrl)
  if (resumePositionMs !== undefined && resumePositionMs > 0) {
    player.seekToMs(resumePositionMs)
  }
}

export async function startLocalPlayback(
  client: PlixClient,
  player: MediaPlayer,
  mediaId: string,
  mediaKind: MediaKindDto,
  baseUrl: string,
  options?: StartLocalPlaybackOptions,
): Promise<LocalPlaybackResult> {
  let session: PlaybackSessionResponse
  try {
    session = await client.createPlaybackSession(
      buildPhonePlaybackSessionRequest(mediaId, mediaKind, 'android'),
    )
  } catch (error) {
    if (error instanceof PlixHttpError && error.status === 404) {
      throw new PlaybackUnavailableError('device_parental_blocked')
    }
    throw error
  }
  const mode: PlaybackModeDto = session.mode
  const resumePositionMs = options?.resumePositionMs

  switch (mode) {
    case 'direct_play': {
      if (session.url === null) {
        throw new PlaybackUnavailableError('missing_url')
      }
      await loadPlaybackUrl(player, baseUrl, session.url, resumePositionMs)
      return { sessionId: session.sessionId ?? null, session }
    }
    case 'unavailable':
      throw new PlaybackUnavailableError(session.reason ?? 'unavailable')
    case 'transcode':
    case 'remux': {
      if (session.url === null || session.url.trim() === '') {
        throw new PlaybackUnavailableError('missing_url')
      }
      await loadPlaybackUrl(player, baseUrl, session.url, resumePositionMs)
      return { sessionId: session.sessionId ?? null, session }
    }
    default: {
      const _exhaustive: never = mode
      throw new PlaybackUnavailableError(String(_exhaustive))
    }
  }
}

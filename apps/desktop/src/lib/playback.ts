import type { PlaybackModeDto, PlaybackSessionResponse } from '../api/types'
import { joinStreamUrl } from './urls'

export type PlayOptions = {
  positionMs?: number
}

export function resolvePlayableUrl(
  baseUrl: string,
  session: PlaybackSessionResponse,
): string | null {
  const mode: PlaybackModeDto = session.mode
  switch (mode) {
    case 'direct_play':
    case 'transcode':
    case 'remux':
      return session.url == null ? null : joinStreamUrl(baseUrl, session.url)
    case 'unavailable':
      return null
    default: {
      const _exhaustive: never = mode
      return _exhaustive
    }
  }
}
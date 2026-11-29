import type { PlaybackSessionRequest } from '../api/types'

export function episodePlaybackRequest(mediaId: string): PlaybackSessionRequest {
  return { mediaId, mediaKind: 'episode' }
}
import type {
  ClientCapabilities,
  MediaKindDto,
  PlaybackSessionRequest,
} from '../api/types'

const fallbackCapabilities: ClientCapabilities = {
  video: ['h264'],
  audio: ['aac'],
  containers: ['mp4'],
}

export function castSessionBody(
  mediaId: string,
  mediaKind: MediaKindDto,
  tvId: string,
  reported?: ClientCapabilities | null,
): PlaybackSessionRequest {
  return {
    mediaId,
    mediaKind,
    targetDeviceId: tvId,
    clientCapabilities: reported ?? fallbackCapabilities,
  }
}

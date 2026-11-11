import type { MediaKindDto, PlaybackSessionRequest } from '../api/types'

export function castSessionBody(
  mediaId: string,
  mediaKind: MediaKindDto,
  tvId: string,
): PlaybackSessionRequest {
  return {
    mediaId,
    mediaKind,
    targetDeviceId: tvId,
    clientCapabilities: {
      video: ['h264'],
      audio: ['aac'],
      containers: ['mp4'],
    },
  }
}

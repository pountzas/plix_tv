import type { MediaKindDto, PlaybackSessionRequest } from '../api/types'

export type PhonePlatform = 'android' | 'ios'

export function resolvePhoneStreamUrl(
  baseUrl: string,
  url: string,
  _platform: PhonePlatform,
): string {
  if (url.startsWith('http://') || url.startsWith('https://')) {
    return url
  }
  if (url.startsWith('/')) {
    return `${baseUrl.replace(/\/$/, '')}${url}`
  }
  return url
}

export function buildPhonePlaybackSessionRequest(
  mediaId: string,
  mediaKind: MediaKindDto,
  _platform: PhonePlatform,
): PlaybackSessionRequest {
  return {
    mediaId,
    mediaKind,
    clientCapabilities: {
      video: ['h264'],
      audio: ['aac'],
      containers: ['mp4'],
    },
  }
}

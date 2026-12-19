import type { PlaybackModeDto } from '@plix/api'

export type PlaybackDecision =
  | { kind: 'direct_play'; url: string }
  | { kind: 'hls'; url: string }
  | { kind: 'unavailable'; reason: string }

export function resolvePlaybackUrl(baseUrl: string, url: string): string {
  if (url.startsWith('http://') || url.startsWith('https://')) {
    return url
  }
  const base = baseUrl.replace(/\/$/, '')
  return url.startsWith('/') ? `${base}${url}` : `${base}/${url}`
}

export function mapPlaybackSession(
  jsonMode: PlaybackModeDto,
  url: string | null,
  reason: string | null,
  baseUrl: string,
): PlaybackDecision {
  switch (jsonMode) {
    case 'direct_play': {
      if (!url) {
        return { kind: 'unavailable', reason: reason ?? 'missing_url' }
      }
      return { kind: 'direct_play', url: resolvePlaybackUrl(baseUrl, url) }
    }
    case 'remux':
    case 'transcode': {
      if (!url) {
        return { kind: 'unavailable', reason: reason ?? 'missing_url' }
      }
      return { kind: 'hls', url: resolvePlaybackUrl(baseUrl, url) }
    }
    case 'unavailable':
      return { kind: 'unavailable', reason: reason ?? 'unavailable' }
    default: {
      const exhaustive: never = jsonMode
      return exhaustive
    }
  }
}

export function streamUsesHls(url: string): boolean {
  return url.includes('/transcode/') || url.endsWith('.m3u8')
}
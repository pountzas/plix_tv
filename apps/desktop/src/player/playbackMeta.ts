import type { PlaybackModeDto } from '../api/types'

export function formatPlaybackModeLabel(mode: PlaybackModeDto): string {
  switch (mode) {
    case 'direct_play':
      return 'Direct play'
    case 'transcode':
      return 'Transcoding'
    case 'remux':
      return 'Remux'
    case 'unavailable':
      return 'Unavailable'
    default: {
      const _exhaustive: never = mode
      return String(_exhaustive)
    }
  }
}

export function formatVideoResolutionLabel(
  height: number | null | undefined,
): string | null {
  if (height === null || height === undefined || height <= 0) {
    return null
  }
  if (height >= 2160) {
    return '4K'
  }
  if (height >= 1440) {
    return '1440p'
  }
  if (height >= 1080) {
    return '1080p'
  }
  if (height >= 720) {
    return '720p'
  }
  if (height >= 480) {
    return '480p'
  }
  return `${height}p`
}

export function formatPlayerTitleLine(input: {
  title: string
  year?: number | null
  mode: PlaybackModeDto
  videoHeight?: number | null
}): string {
  const parts = [input.title]
  if (input.year != null) {
    parts.push(input.year.toString())
  }
  parts.push(formatPlaybackModeLabel(input.mode))
  const resolution = formatVideoResolutionLabel(input.videoHeight)
  if (resolution != null) {
    parts.push(resolution)
  }
  return parts.join(' · ')
}
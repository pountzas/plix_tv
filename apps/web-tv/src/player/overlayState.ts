export const CAST_PLAYER_TITLE = 'Play on TV'

export const PLAYER_OVERLAY_AUTO_HIDE_MS = 5_000
export const PLAYER_OVERLAY_SEEK_STEP_MS = 10_000

export type OverlayVisibilityState = { visible: boolean }

export type OverlayVisibilityEvent =
  | { kind: 'show' }
  | { kind: 'hide' }
  | { kind: 'userInteraction' }

export function reduceOverlayVisibility(
  _state: OverlayVisibilityState,
  event: OverlayVisibilityEvent,
): OverlayVisibilityState {
  switch (event.kind) {
    case 'show':
    case 'userInteraction':
      return { visible: true }
    case 'hide':
      return { visible: false }
    default: {
      const exhaustive: never = event
      return exhaustive
    }
  }
}

export function clampSeekPosition(
  positionMs: number,
  deltaMs: number,
  durationMs: number,
): number {
  const target = positionMs + deltaMs
  const upperBound = durationMs > 0 ? durationMs : Number.MAX_SAFE_INTEGER
  return Math.min(Math.max(target, 0), upperBound)
}

export function formatPlayerTimestamp(positionMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(positionMs / 1_000))
  const hours = Math.floor(totalSeconds / 3_600)
  const minutes = Math.floor((totalSeconds % 3_600) / 60)
  const seconds = totalSeconds % 60
  const pad = (value: number) => value.toString().padStart(2, '0')
  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}`
  }
  return `${minutes}:${pad(seconds)}`
}

export function playbackModeLabel(jsonMode: string): string {
  switch (jsonMode) {
    case 'direct_play':
      return 'Direct play'
    case 'transcode':
      return 'Transcode'
    case 'remux':
      return 'Remux'
    case 'unavailable':
      return 'Unavailable'
    default:
      return jsonMode.replace(/_/g, ' ')
  }
}

export function buildPlayerHeader(title: string | null, playbackMode: string | null): string {
  const parts: string[] = []
  const trimmedTitle = title?.trim()
  if (trimmedTitle) {
    parts.push(trimmedTitle)
  }
  const trimmedMode = playbackMode?.trim()
  if (trimmedMode) {
    parts.push(trimmedMode)
  }
  return parts.join(' · ')
}

export function playbackModeJsonFromStreamUrl(url: string): string {
  if (url.includes('/transcode/') || url.endsWith('.m3u8')) {
    return 'transcode'
  }
  return 'direct_play'
}

export function scrubberProgressPercent(
  positionMs: number,
  durationMs: number,
): number {
  if (durationMs <= 0) {
    return 0
  }
  return Math.min(100, Math.max(0, (positionMs / durationMs) * 100))
}
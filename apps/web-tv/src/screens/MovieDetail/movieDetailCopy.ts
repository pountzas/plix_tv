import { formatPlaybackClock } from '../HomeScreen/homeCopy'

export function formatMovieHeaderMeta(
  year: number | null | undefined,
  durationMs: number | null | undefined,
): string {
  const parts: string[] = []
  if (year != null) {
    parts.push(String(year))
  }
  const duration = formatDurationShort(durationMs ?? null)
  if (duration != null) {
    parts.push(duration)
  }
  return parts.join(' · ')
}

function formatDurationShort(ms: number | null): string | null {
  if (ms == null || ms <= 0) {
    return null
  }
  const totalMinutes = Math.round((ms + 30_000) / 60_000)
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  if (hours > 0 && minutes > 0) {
    return `${hours}h ${minutes}m`
  }
  if (hours > 0) {
    return `${hours}h`
  }
  return `${minutes}m`
}

export function shouldShowMovieResume(
  progressMs: number | null | undefined,
  watched: boolean,
): boolean {
  return !watched && progressMs != null && progressMs > 0
}

export function movieResumeButtonLabel(progressMs: number): string {
  return `Resume from ${formatPlaybackClock(progressMs)}`
}

export function movieStartPositionMs(
  progressMs: number | null | undefined,
  fromStart: boolean,
  watched: boolean,
): number {
  if (fromStart || watched || progressMs == null || progressMs <= 0) {
    return 0
  }
  return progressMs
}
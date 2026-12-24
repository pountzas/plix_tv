import type { ContinueWatchingItemDto } from '@plix/api'

function joinSubtitleParts(parts: (string | null | undefined)[]): string {
  return parts
    .filter((part) => part != null && part.length > 0)
    .join(' · ')
}

export function continueWatchingCardTitle(item: ContinueWatchingItemDto): string {
  if (item.mediaKind === 'episode' && item.showTitle != null) {
    const code =
      item.seasonNumber != null && item.episodeNumber != null
        ? `S${item.seasonNumber} E${item.episodeNumber}`
        : item.title
    return `${item.showTitle} · ${code}`
  }
  return item.title
}

export function continueWatchingCardSubtitle(
  item: ContinueWatchingItemDto,
  movieYearById: Record<string, number | null | undefined>,
): string {
  if (item.mediaKind === 'episode') {
    const titlePart =
      item.title.trim().length > 0 ? `'${item.title}'` : null
    const left =
      item.positionMs != null
        ? continueWatchingTimeLeftMs(item.positionMs, item.durationMs ?? null)
        : null
    const timePart =
      left != null
        ? `${formatPlaybackClock(left)} left`
        : item.progressMode === 'opened'
          ? 'Continue'
          : null
    return joinSubtitleParts([titlePart, timePart])
  }
  const year = movieYearById[item.mediaId]
  const yearPart = year != null ? String(year) : null
  const resumePart =
    item.positionMs != null
      ? `resume ${formatPlaybackClock(item.positionMs)}`
      : item.progressMode === 'opened'
        ? 'Continue'
        : null
  return joinSubtitleParts([yearPart, resumePart])
}

function continueWatchingTimeLeftMs(
  positionMs: number,
  durationMs: number | null,
): number | null {
  if (durationMs == null || durationMs <= 0) {
    return null
  }
  return Math.max(0, durationMs - positionMs)
}

export function progressFraction(
  positionMs: number | undefined,
  durationMs: number | null | undefined,
): number | null {
  if (positionMs == null || durationMs == null || durationMs <= 0) {
    return null
  }
  const raw = positionMs / durationMs
  if (raw < 0) {
    return 0
  }
  if (raw > 1) {
    return 1
  }
  return raw
}

export function showsSeasonLabel(seasonCount: number | undefined): string {
  const count = seasonCount ?? 0
  if (count <= 0) {
    return ''
  }
  if (count === 1) {
    return '1 season'
  }
  return `${count} seasons`
}

export function formatPlaybackClock(ms: number): string {
  const totalSec = Math.floor(ms / 1000)
  const hours = Math.floor(totalSec / 3600)
  const minutes = Math.floor((totalSec % 3600) / 60)
  const seconds = totalSec % 60
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
  }
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}
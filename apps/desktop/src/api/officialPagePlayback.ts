import type { GreekFreeTvChannelId } from './types'

export const GREEK_FREE_TV_MEDIA_ID_PREFIX = 'gftv:'

export function isOfficialPageMediaId(mediaId: string): boolean {
  return mediaId.startsWith(GREEK_FREE_TV_MEDIA_ID_PREFIX)
}

export function greekCatalogVisibleForWatchRegion(region: string): boolean {
  const normalized = region.trim().toUpperCase()
  if (normalized === '') {
    return true
  }
  return normalized === 'GR'
}

export type LibraryPlaybackIntent = 'local' | 'officialBrowser'

export function playbackIntentForMedia(
  mediaId: string,
  watchRegion: string,
): LibraryPlaybackIntent {
  if (
    greekCatalogVisibleForWatchRegion(watchRegion) &&
    isOfficialPageMediaId(mediaId)
  ) {
    return 'officialBrowser'
  }
  return 'local'
}

export function assertHttpsOfficialUrl(url: string): string {
  const parsed = new URL(url)
  if (parsed.protocol !== 'https:') {
    throw new Error('Only https official pages can be opened')
  }
  return parsed.toString()
}

export function greekFreeTvSectionLabel(locale?: string): string {
  return locale?.toLowerCase().startsWith('el') === true
    ? 'Δωρεάν ελληνική TV'
    : 'Greek free TV'
}

export function greekFreeTvBrowseSubtitle(): string {
  return 'Δωρεάν ελληνική TV · official channel pages, opened in your browser'
}

export function greekFreeTvContinueSectionSubtitle(): string {
  return 'Last opened · no progress bar, the official page keeps your place if it can'
}

export function greekFreeTvDetailPlaybackHint(): string {
  return "Plays on the channel's site in your system browser — no progress bar here."
}

export const OFFICIAL_PAGE_BADGE_LABEL = 'Official page'
export const OPENS_IN_BROWSER_BADGE_LABEL = 'Opens in browser'

export function officialContinueEpisodeLine(item: {
  showTitle?: string | null
  seasonNumber?: number | null
  episodeNumber?: number | null
}): string | null {
  if (
    item.seasonNumber != null &&
    item.episodeNumber != null &&
    item.showTitle != null &&
    item.showTitle.trim() !== ''
  ) {
    return `${item.showTitle} · S${String(item.seasonNumber)} · E${String(item.episodeNumber)}`
  }
  if (item.seasonNumber != null && item.episodeNumber != null) {
    return `S${String(item.seasonNumber)} · E${String(item.episodeNumber)}`
  }
  return null
}

export function officialPlayButtonLabel(
  channelId: GreekFreeTvChannelId,
  officialPageUrl?: string,
): string {
  if (channelId === 'ertflix') {
    return 'Open on ertflix.gr'
  }
  if (officialPageUrl != null && officialPageUrl.trim() !== '') {
    try {
      const host = new URL(officialPageUrl).hostname.replace(/^www\./, '')
      return `Play on ${host}`
    } catch {
      // fall through
    }
  }
  return 'Play in the system browser'
}

export function filterGreekFreeTvContinueWatching<T extends { mediaId: string }>(
  items: readonly T[],
): T[] {
  return items.filter((item) => isOfficialPageMediaId(item.mediaId))
}

export function excludeOfficialPageFromLibraryContinueWatching<
  T extends { mediaId: string },
>(items: readonly T[]): T[] {
  return items.filter((item) => !isOfficialPageMediaId(item.mediaId))
}

export function shouldHideGreekFreeTvSection(watchRegion: string): boolean {
  return !greekCatalogVisibleForWatchRegion(watchRegion)
}
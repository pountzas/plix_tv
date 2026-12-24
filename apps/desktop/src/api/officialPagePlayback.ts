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

export function officialPlayButtonLabel(channelId: GreekFreeTvChannelId): string {
  if (channelId === 'ertflix') {
    return 'Open on ertflix.gr'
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
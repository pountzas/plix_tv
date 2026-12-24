import type { ContinueWatchingItemDto, MediaKindDto } from '@plix/api'

export type HomeNavigationTarget =
  | { kind: 'playMovie'; movieId: string }
  | { kind: 'showDetail'; showId: string }
  | {
      kind: 'resumeContinue'
      mediaId: string
      mediaKind: MediaKindDto
      positionMs?: number
      title?: string
    }
  | { kind: 'settings' }

export function navigationTargetForContinue(
  item: ContinueWatchingItemDto,
): HomeNavigationTarget {
  if (item.mediaKind === 'movie') {
    return { kind: 'playMovie', movieId: item.mediaId }
  }
  return {
    kind: 'resumeContinue',
    mediaId: item.mediaId,
    mediaKind: item.mediaKind,
    positionMs: item.positionMs,
    title: item.title,
  }
}
import type { ContinueWatchingItemDto } from '../api/types'

export function continueWatchingResumeTitle(
  item: ContinueWatchingItemDto,
): string {
  return item.mediaKind === 'episode'
    ? (item.showTitle ?? item.title)
    : item.title
}

export function resumeErrorMessage(title: string): string {
  return `Couldn't resume ${title}`
}
import {
  resolveWatchHandoff,
  type WatchHandoffResult,
} from '@plix/watch-providers'

export function browseUrlFromHandoff(result: WatchHandoffResult): string | null {
  switch (result.kind) {
    case 'titleLink':
    case 'tmdbWatchUrl':
    case 'homepage':
      return result.url
    case 'unavailable':
    case 'notInstalled':
    case 'launchApp':
      return null
    default: {
      const unhandled: never = result
      return unhandled
    }
  }
}

export function resolveDesktopWatchHandoff(input: {
  providerId: number
  tmdbWatchUrl?: string | null
  serviceTitleId?: string
}): WatchHandoffResult {
  return resolveWatchHandoff({
    providerId: input.providerId,
    platform: 'desktop',
    tmdbWatchUrl: input.tmdbWatchUrl ?? undefined,
    serviceTitleId: input.serviceTitleId,
    isPackageInstalled: true,
  })
}

export async function openWatchHandoffInBrowser(
  result: WatchHandoffResult,
  openExternal: (url: string) => Promise<void>,
): Promise<void> {
  const url = browseUrlFromHandoff(result)
  if (url == null) {
    throw new Error('This service is not available to open')
  }
  await openExternal(url)
}
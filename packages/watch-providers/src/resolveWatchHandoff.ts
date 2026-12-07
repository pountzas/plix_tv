import { getWatchProvider } from './providersMap.js'
import type {
  ResolveWatchHandoffInput,
  WatchHandoffResult,
  WatchPlatform,
  WatchProviderEntry,
} from './types.js'

function packageForPlatform(platform: WatchPlatform, entry: WatchProviderEntry) {
  if (platform === 'tv') {
    return entry.packages.tv
  }
  return entry.packages.phone ?? entry.packages.tv
}

function buildTitleUrl(
  platform: WatchPlatform,
  pattern: string,
  tvPattern: string | undefined,
  serviceTitleId: string,
): string | null {
  const template = platform === 'tv' && tvPattern ? tvPattern : pattern
  if (template.includes('/watch/')) {
    return null
  }
  const encodedId = encodeURIComponent(serviceTitleId)
  if (!encodedId) {
    return null
  }
  return template.replace('{id}', encodedId)
}

export function resolveWatchHandoff(input: ResolveWatchHandoffInput): WatchHandoffResult {
  const provider = getWatchProvider(input.providerId)
  if (!provider) {
    return { kind: 'unavailable' }
  }

  const packageName = packageForPlatform(input.platform, provider)
  const installed = input.isPackageInstalled === true

  if (input.platform === 'tv' && !installed) {
    return { kind: 'notInstalled', homepage: provider.homepage, packageName }
  }

  if (input.serviceTitleId && provider.titleLinks && !provider.launchOnly) {
    const titleUrl = buildTitleUrl(
      input.platform,
      provider.titleLinks.pattern,
      provider.titleLinks.tvPattern,
      input.serviceTitleId,
    )
    if (titleUrl) {
      return { kind: 'titleLink', url: titleUrl }
    }
  }

  if (input.platform === 'tv') {
    return {
      kind: 'launchApp',
      packageName,
      searchTitleHint: input.titleSearchHint,
    }
  }

  if (input.tmdbWatchUrl) {
    return { kind: 'tmdbWatchUrl', url: input.tmdbWatchUrl }
  }

  return { kind: 'homepage', url: provider.homepage }
}
import type { WatchProviderDto } from '../api/types'
import type { WatchOnPreferences } from './watchOnPreferences'

const ALLOWED_MONETIZATION = new Set<WatchProviderDto['monetization']>([
  'flatrate',
  'ads',
  'free',
])

export function filterAllowedWatchProviders(
  providers: WatchProviderDto[],
): WatchProviderDto[] {
  return providers.filter((provider) =>
    ALLOWED_MONETIZATION.has(provider.monetization),
  )
}

export function justWatchLinkUrl(
  region: string,
  justwatchUrl: string | null | undefined,
): string {
  const trimmed = justwatchUrl?.trim()
  if (trimmed != null && trimmed !== '') {
    return trimmed
  }
  return `https://www.justwatch.com/${region.trim().toLowerCase()}`
}

export function filterVisibleWatchProviders(
  providers: WatchProviderDto[],
  prefs: WatchOnPreferences,
): WatchProviderDto[] {
  const allowed = providers.filter((provider) =>
    ALLOWED_MONETIZATION.has(provider.monetization),
  )

  const ticks = prefs.subscribedProviderIds
  const hasTicks = ticks.size > 0

  let visible = allowed
  if (hasTicks && !prefs.showAllServices) {
    visible = allowed.filter((provider) => ticks.has(provider.providerId))
  }

  return [...visible].sort((left, right) => {
    if (hasTicks) {
      const leftTicked = ticks.has(left.providerId) ? 0 : 1
      const rightTicked = ticks.has(right.providerId) ? 0 : 1
      if (leftTicked !== rightTicked) {
        return leftTicked - rightTicked
      }
    }
    return left.displayPriority - right.displayPriority
  })
}
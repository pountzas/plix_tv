import type { WatchProviderDto, WatchProvidersDto } from '../api/types'

export const WATCH_REGION_STORAGE_KEY = 'plix.watch.region'
export const SUBSCRIBED_PROVIDER_IDS_STORAGE_KEY = 'plix.watch.subscribedProviderIds'
export const SHOW_ALL_SERVICES_STORAGE_KEY = 'plix.watch.showAllServices'

export const DEFAULT_WATCH_REGION = 'GR'

const ALLOWED_MONETIZATION = new Set<WatchProviderDto['monetization']>([
  'flatrate',
  'ads',
  'free',
])

export type WatchOnPreferences = {
  region: string
  subscribedProviderIds: number[]
  showAllServices: boolean
}

export function parseSubscribedProviderIds(raw: string | null): number[] {
  if (raw === null || raw.trim() === '') {
    return []
  }
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) {
      return []
    }
    return parsed.filter((value): value is number => typeof value === 'number')
  } catch {
    return []
  }
}

export function parseShowAllServices(raw: string | null): boolean {
  return raw === 'true'
}

export function parseWatchRegion(raw: string | null): string {
  const trimmed = raw?.trim() ?? ''
  if (trimmed.length === 2) {
    return trimmed.toUpperCase()
  }
  return DEFAULT_WATCH_REGION
}

function isAllowedMonetization(
  monetization: string,
): monetization is WatchProviderDto['monetization'] {
  return ALLOWED_MONETIZATION.has(monetization as WatchProviderDto['monetization'])
}

export function filterAllowedProviders(
  providers: WatchProviderDto[],
): WatchProviderDto[] {
  return providers.filter((provider) => isAllowedMonetization(provider.monetization))
}

export function visibleWatchProviders(
  providers: WatchProviderDto[],
  prefs: Pick<WatchOnPreferences, 'subscribedProviderIds' | 'showAllServices'>,
): WatchProviderDto[] {
  const allowed = filterAllowedProviders(providers)
  const ticked = new Set(prefs.subscribedProviderIds)
  const shouldHideUnticked = ticked.size > 0 && !prefs.showAllServices
  const filtered = shouldHideUnticked
    ? allowed.filter((provider) => ticked.has(provider.providerId))
    : allowed
  return sortWatchProviders(filtered, ticked)
}

export function sortWatchProviders(
  providers: WatchProviderDto[],
  subscribedProviderIds: Iterable<number> = [],
): WatchProviderDto[] {
  const ticked = new Set(subscribedProviderIds)
  return [...providers].sort((left, right) => {
    const leftTicked = ticked.has(left.providerId) ? 0 : 1
    const rightTicked = ticked.has(right.providerId) ? 0 : 1
    if (leftTicked !== rightTicked) {
      return leftTicked - rightTicked
    }
    if (left.displayPriority !== right.displayPriority) {
      return left.displayPriority - right.displayPriority
    }
    return left.name.localeCompare(right.name)
  })
}

export function shouldShowWatchOnRow(providers: WatchProviderDto[]): boolean {
  return providers.length > 0
}

export function resolveJustWatchUrl(
  dto: Pick<WatchProvidersDto, 'justwatchUrl' | 'region'>,
): string {
  if (typeof dto.justwatchUrl === 'string' && dto.justwatchUrl.trim() !== '') {
    return dto.justwatchUrl
  }
  const region = dto.region.trim().toLowerCase()
  if (region === 'us') {
    return 'https://www.justwatch.com/us'
  }
  if (region === 'gr') {
    return 'https://www.justwatch.com/gr'
  }
  if (region.length === 2) {
    return `https://www.justwatch.com/${region}`
  }
  return 'https://www.justwatch.com/'
}

export function watchProviderLogoUri(
  logoUrl: string | null | undefined,
  pairing: { baseUrl: string; token: string },
): { uri: string; headers: { Authorization: string } } | null {
  if (typeof logoUrl !== 'string' || logoUrl.trim() === '') {
    return null
  }
  const base = pairing.baseUrl.replace(/\/$/, '')
  const path = logoUrl.startsWith('/') ? logoUrl : `/${logoUrl}`
  return { uri: `${base}${path}`, headers: { Authorization: `Bearer ${pairing.token}` } }
}

export const TMDB_ATTRIBUTION =
  'This product uses the TMDB API but is not endorsed or certified by TMDB.'
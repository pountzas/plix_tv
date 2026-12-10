const REGION_KEY = 'plix.desktop.watchRegion'
const SUBSCRIBED_KEY = 'plix.desktop.watchSubscribedProviderIds'
const SHOW_ALL_KEY = 'plix.desktop.watchShowAllServices'

export const DESKTOP_WATCH_REGION_KEY = REGION_KEY
export const DESKTOP_SUBSCRIBED_PROVIDER_IDS_KEY = SUBSCRIBED_KEY
export const DESKTOP_SHOW_ALL_SERVICES_KEY = SHOW_ALL_KEY

const DEFAULT_WATCH_REGION = 'GR'

export type WatchOnPreferences = {
  region: string
  subscribedProviderIds: ReadonlySet<number>
  showAllServices: boolean
}

export const DEFAULT_WATCH_ON_PREFERENCES: WatchOnPreferences = {
  region: DEFAULT_WATCH_REGION,
  subscribedProviderIds: new Set(),
  showAllServices: false,
}

function readStorageBacking(): Storage | null {
  if (typeof globalThis.localStorage === 'undefined') {
    return null
  }
  return globalThis.localStorage
}

export function readWatchOnPreferences(
  storage: Storage | null = readStorageBacking(),
): WatchOnPreferences {
  if (storage == null) {
    return DEFAULT_WATCH_ON_PREFERENCES
  }

  const regionRaw = storage.getItem(REGION_KEY)
  const region =
    regionRaw != null && regionRaw.trim() !== ''
      ? regionRaw.trim().toUpperCase()
      : DEFAULT_WATCH_REGION

  const subscribedRaw = storage.getItem(SUBSCRIBED_KEY)
  let subscribedProviderIds = new Set<number>()
  if (subscribedRaw != null && subscribedRaw.trim() !== '') {
    try {
      const parsed: unknown = JSON.parse(subscribedRaw)
      if (Array.isArray(parsed)) {
        subscribedProviderIds = new Set(
          parsed.filter((value): value is number => typeof value === 'number'),
        )
      }
    } catch {
      subscribedProviderIds = new Set()
    }
  }

  const showAllRaw = storage.getItem(SHOW_ALL_KEY)
  const showAllServices = showAllRaw === 'true'

  return {
    region,
    subscribedProviderIds,
    showAllServices,
  }
}

export function writeWatchRegion(
  region: string,
  storage: Storage | null = readStorageBacking(),
): void {
  if (storage == null) {
    return
  }
  storage.setItem(REGION_KEY, region.trim().toUpperCase())
}

export function writeSubscribedProviderIds(
  subscribedProviderIds: ReadonlySet<number>,
  storage: Storage | null = readStorageBacking(),
): void {
  if (storage == null) {
    return
  }
  const sorted = [...subscribedProviderIds].sort((left, right) => left - right)
  storage.setItem(SUBSCRIBED_KEY, JSON.stringify(sorted))
}

export function writeShowAllServices(
  showAllServices: boolean,
  storage: Storage | null = readStorageBacking(),
): void {
  if (storage == null) {
    return
  }
  storage.setItem(SHOW_ALL_KEY, showAllServices ? 'true' : 'false')
}

export function toggleSubscribedProviderId(
  subscribedProviderIds: ReadonlySet<number>,
  providerId: number,
): Set<number> {
  const next = new Set(subscribedProviderIds)
  if (next.has(providerId)) {
    next.delete(providerId)
  } else {
    next.add(providerId)
  }
  return next
}
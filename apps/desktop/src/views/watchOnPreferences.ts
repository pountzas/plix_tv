const REGION_KEY = 'plix.desktop.watchRegion'
const SUBSCRIBED_KEY = 'plix.desktop.watchSubscribedProviderIds'
const SHOW_ALL_KEY = 'plix.desktop.watchShowAllServices'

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

function readStorage(): Storage | null {
  if (typeof globalThis.localStorage === 'undefined') {
    return null
  }
  return globalThis.localStorage
}

export function readWatchOnPreferences(
  storage: Storage | null = readStorage(),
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
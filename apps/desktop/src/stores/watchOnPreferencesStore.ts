import { create } from 'zustand'
import {
  readWatchOnPreferences,
  toggleSubscribedProviderId,
  writeShowAllServices,
  writeSubscribedProviderIds,
  writeWatchRegion,
  type WatchOnPreferences,
} from '../views/watchOnPreferences'

type WatchOnPreferencesState = {
  prefs: WatchOnPreferences
  hydrateFromStorage: () => void
  setRegion: (region: string) => void
  toggleProvider: (providerId: number) => void
  setShowAllServices: (showAllServices: boolean) => void
}

export const useWatchOnPreferencesStore = create<WatchOnPreferencesState>()((set, get) => ({
  prefs: readWatchOnPreferences(),
  hydrateFromStorage: () => {
    set({ prefs: readWatchOnPreferences() })
  },
  setRegion: (region) => {
    const normalized = region.trim().toUpperCase()
    writeWatchRegion(normalized)
    set({
      prefs: {
        ...get().prefs,
        region: normalized,
      },
    })
  },
  toggleProvider: (providerId) => {
    const subscribedProviderIds = toggleSubscribedProviderId(
      get().prefs.subscribedProviderIds,
      providerId,
    )
    writeSubscribedProviderIds(subscribedProviderIds)
    set({
      prefs: {
        ...get().prefs,
        subscribedProviderIds,
      },
    })
  },
  setShowAllServices: (showAllServices) => {
    writeShowAllServices(showAllServices)
    set({
      prefs: {
        ...get().prefs,
        showAllServices,
      },
    })
  },
}))
import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useWatchOnPreferencesStore } from '../stores/watchOnPreferencesStore'
import type { PlixClient } from '../api/types'
import { fetchSettingsWatchProviders } from './settingsWatchProviderFetch'
import {
  fallbackSettingsProviderOptions,
  mergeSettingsProviderOptions,
} from './settingsWatchProviderOptions'
import { TMDB_ATTRIBUTION } from './WatchOnRow'

export const SETTINGS_WATCH_PROVIDERS_STALE_MS = 5 * 60 * 1000

export function useSettingsWatchSection(client: PlixClient) {
  const prefs = useWatchOnPreferencesStore((state) => state.prefs)
  const setRegion = useWatchOnPreferencesStore((state) => state.setRegion)
  const toggleProvider = useWatchOnPreferencesStore((state) => state.toggleProvider)
  const setShowAllServices = useWatchOnPreferencesStore((state) => state.setShowAllServices)

  const fallback = useMemo(() => fallbackSettingsProviderOptions(), [])

  const providersQuery = useQuery({
    queryKey: ['settings-watch-providers', prefs.region],
    queryFn: () => fetchSettingsWatchProviders(client, prefs.region),
    staleTime: SETTINGS_WATCH_PROVIDERS_STALE_MS,
  })

  const providerOptions = useMemo(
    () => mergeSettingsProviderOptions(providersQuery.data ?? [], fallback),
    [fallback, providersQuery.data],
  )

  return {
    prefs,
    providerOptions,
    tmdbAttribution: TMDB_ATTRIBUTION,
    setRegion,
    toggleProvider,
    setShowAllServices,
  }
}
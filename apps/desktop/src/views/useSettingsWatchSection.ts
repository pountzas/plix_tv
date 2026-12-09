import { useEffect, useMemo, useState } from 'react'
import { useWatchOnPreferencesStore } from '../stores/watchOnPreferencesStore'
import type { PlixClient } from '../api/types'
import { fetchSettingsWatchProviders } from './settingsWatchProviderFetch'
import {
  fallbackSettingsProviderOptions,
  mergeSettingsProviderOptions,
  type SettingsProviderOption,
} from './settingsWatchProviderOptions'
import { TMDB_ATTRIBUTION } from './WatchOnRow'

export function useSettingsWatchSection(client: PlixClient) {
  const prefs = useWatchOnPreferencesStore((state) => state.prefs)
  const setRegion = useWatchOnPreferencesStore((state) => state.setRegion)
  const toggleProvider = useWatchOnPreferencesStore((state) => state.toggleProvider)
  const setShowAllServices = useWatchOnPreferencesStore((state) => state.setShowAllServices)

  const [providerOptions, setProviderOptions] = useState<SettingsProviderOption[]>(
    fallbackSettingsProviderOptions,
  )
  const fallback = useMemo(() => fallbackSettingsProviderOptions(), [])

  useEffect(() => {
    const alive = { current: true }
    void (async () => {
      const fromServer = await fetchSettingsWatchProviders(client, prefs.region)
      if (!alive.current) {
        return
      }
      setProviderOptions(mergeSettingsProviderOptions(fromServer, fallback))
    })()
    return () => {
      alive.current = false
    }
  }, [client, fallback, prefs.region])

  return {
    prefs,
    providerOptions,
    tmdbAttribution: TMDB_ATTRIBUTION,
    setRegion,
    toggleProvider,
    setShowAllServices,
  }
}
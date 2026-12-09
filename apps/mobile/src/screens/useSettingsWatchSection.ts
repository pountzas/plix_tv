import { useCallback, useEffect, useMemo, useState } from 'react'
import type { PlixClient } from '../api/types'
import type { KeyValueStore } from '../pairing/pairingStore'
import { createEffectAliveToken } from '../lib/effectAlive'
import { fetchSettingsWatchProviders } from './settingsWatchProviderFetch'
import {
  fallbackSettingsProviderOptions,
  mergeSettingsProviderOptions,
  type SettingsProviderOption,
} from './settingsWatchProviderOptions'
import { TMDB_ATTRIBUTION, type WatchOnPreferences } from './watchOn'
import {
  loadWatchOnPreferences,
  saveShowAllServices,
  saveSubscribedProviderIds,
  saveWatchRegion,
  toggleSubscribedProviderId,
} from './watchOnPreferences'

export function useSettingsWatchSection(input: {
  client: PlixClient | null
  store: KeyValueStore
}) {
  const { client, store } = input
  const [prefs, setPrefs] = useState<WatchOnPreferences | null>(null)
  const [providerOptions, setProviderOptions] = useState<SettingsProviderOption[]>(
    fallbackSettingsProviderOptions,
  )
  const fallback = useMemo(() => fallbackSettingsProviderOptions(), [])

  useEffect(() => {
    const alive = createEffectAliveToken()
    void (async () => {
      const loaded = await loadWatchOnPreferences(store)
      if (!alive.isAlive()) {
        return
      }
      setPrefs(loaded)
    })()
    return () => {
      alive.dispose()
    }
  }, [store])

  useEffect(() => {
    if (client === null || prefs === null) {
      return
    }
    const alive = createEffectAliveToken()
    void (async () => {
      const fromServer = await fetchSettingsWatchProviders(client, prefs.region)
      if (!alive.isAlive()) {
        return
      }
      setProviderOptions(mergeSettingsProviderOptions(fromServer, fallback))
    })()
    return () => {
      alive.dispose()
    }
  }, [client, fallback, prefs])

  const setRegion = useCallback(
    async (region: string) => {
      if (prefs === null) {
        return
      }
      const next = { ...prefs, region: region.toUpperCase() }
      setPrefs(next)
      await saveWatchRegion(store, region)
    },
    [prefs, store],
  )

  const toggleProvider = useCallback(
    async (providerId: number) => {
      if (prefs === null) {
        return
      }
      const subscribedProviderIds = toggleSubscribedProviderId(
        prefs.subscribedProviderIds,
        providerId,
      )
      const next = { ...prefs, subscribedProviderIds }
      setPrefs(next)
      await saveSubscribedProviderIds(store, subscribedProviderIds)
    },
    [prefs, store],
  )

  const setShowAllServices = useCallback(
    async (showAllServices: boolean) => {
      if (prefs === null) {
        return
      }
      const next = { ...prefs, showAllServices }
      setPrefs(next)
      await saveShowAllServices(store, showAllServices)
    },
    [prefs, store],
  )

  return {
    ready: prefs !== null,
    prefs,
    providerOptions,
    tmdbAttribution: TMDB_ATTRIBUTION,
    setRegion,
    toggleProvider,
    setShowAllServices,
  }
}
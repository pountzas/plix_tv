import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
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
  const prefsRef = useRef<WatchOnPreferences | null>(null)
  const [providerOptions, setProviderOptions] = useState<SettingsProviderOption[]>(
    fallbackSettingsProviderOptions,
  )
  const fallback = useMemo(() => fallbackSettingsProviderOptions(), [])

  useEffect(() => {
    prefsRef.current = prefs
  }, [prefs])

  useEffect(() => {
    const alive = createEffectAliveToken()
    void (async () => {
      const loaded = await loadWatchOnPreferences(store)
      if (!alive.isAlive()) {
        return
      }
      setPrefs(loaded)
      prefsRef.current = loaded
    })()
    return () => {
      alive.dispose()
    }
  }, [store])

  const region = prefs?.region ?? null

  useEffect(() => {
    if (client === null || region === null) {
      return
    }
    const alive = createEffectAliveToken()
    void (async () => {
      const fromServer = await fetchSettingsWatchProviders(client, region)
      if (!alive.isAlive()) {
        return
      }
      setProviderOptions(mergeSettingsProviderOptions(fromServer, fallback))
    })()
    return () => {
      alive.dispose()
    }
  }, [client, fallback, region])

  const persistPrefs = useCallback(
    async (
      next: WatchOnPreferences,
      save: (value: WatchOnPreferences) => Promise<void>,
    ) => {
      const previous = prefsRef.current
      if (previous === null) {
        return
      }
      setPrefs(next)
      prefsRef.current = next
      try {
        await save(next)
      } catch {
        setPrefs(previous)
        prefsRef.current = previous
      }
    },
    [],
  )

  const setRegion = useCallback(
    async (nextRegion: string) => {
      const current = prefsRef.current
      if (current === null) {
        return
      }
      const normalized = nextRegion.trim().toUpperCase()
      const next = { ...current, region: normalized }
      await persistPrefs(next, async () => {
        await saveWatchRegion(store, normalized)
      })
    },
    [persistPrefs, store],
  )

  const toggleProvider = useCallback(
    async (providerId: number) => {
      const current = prefsRef.current
      if (current === null) {
        return
      }
      const subscribedProviderIds = toggleSubscribedProviderId(
        current.subscribedProviderIds,
        providerId,
      )
      const next = { ...current, subscribedProviderIds }
      await persistPrefs(next, async () => {
        await saveSubscribedProviderIds(store, subscribedProviderIds)
      })
    },
    [persistPrefs, store],
  )

  const setShowAllServices = useCallback(
    async (showAllServices: boolean) => {
      const current = prefsRef.current
      if (current === null) {
        return
      }
      const next = { ...current, showAllServices }
      await persistPrefs(next, async () => {
        await saveShowAllServices(store, showAllServices)
      })
    },
    [persistPrefs, store],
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
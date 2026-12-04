import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  loadPairing,
  type KeyValueStore,
  type StoredPairing,
} from '../pairing/pairingStore'
import { createSecureStoreAdapter } from '../pairing/secureStoreAdapter'
import { createEffectAliveToken } from '../lib/effectAlive'
import {
  loadPlaybackPreferences,
  savePlaybackPreferences,
  type PlaybackPreferences,
  type SubtitlePreferenceMode,
} from '../player/playbackPreferences'

function nextSubtitleMode(mode: SubtitlePreferenceMode): SubtitlePreferenceMode {
  if (mode === 'off') {
    return 'auto'
  }
  if (mode === 'auto') {
    return 'en'
  }
  return 'off'
}

export function useSettingsPairingBootstrap(input: {
  onNeedPair: () => void
  store?: KeyValueStore
}) {
  const { onNeedPair, store } = input
  const kvStore = useMemo(() => store ?? createSecureStoreAdapter(), [store])
  const [pairing, setPairing] = useState<StoredPairing | undefined>(undefined)
  const [prefs, setPrefs] = useState<PlaybackPreferences | null>(null)

  useEffect(() => {
    const alive = createEffectAliveToken()
    void (async () => {
      const loaded = await loadPairing(kvStore)
      if (!alive.isAlive()) {
        return
      }
      if (loaded === null) {
        onNeedPair()
        return
      }
      const loadedPrefs = await loadPlaybackPreferences(kvStore)
      if (!alive.isAlive()) {
        return
      }
      setPairing(loaded)
      setPrefs(loadedPrefs)
    })()
    return () => {
      alive.dispose()
    }
  }, [onNeedPair, kvStore])

  const cycleSubtitleMode = useCallback(async () => {
    if (prefs === null) {
      return
    }
    const next = nextSubtitleMode(prefs.subtitleMode)
    const updated = { ...prefs, subtitleMode: next }
    setPrefs(updated)
    await savePlaybackPreferences(updated, kvStore)
  }, [kvStore, prefs])

  const ready = pairing !== undefined && prefs !== null

  return { kvStore, pairing: pairing ?? null, prefs, ready, cycleSubtitleMode }
}
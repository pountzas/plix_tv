import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  loadPairing,
  type KeyValueStore,
  type PairingState,
} from '../pairing/pairingStore'
import { createSecureStoreAdapter } from '../pairing/secureStoreAdapter'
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
  const [pairing, setPairing] = useState<PairingState | undefined>(undefined)
  const [prefs, setPrefs] = useState<PlaybackPreferences | null>(null)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const loaded = await loadPairing(kvStore)
      if (cancelled) {
        return
      }
      if (loaded === null) {
        onNeedPair()
        return
      }
      const loadedPrefs = await loadPlaybackPreferences(kvStore)
      if (cancelled) {
        return
      }
      setPairing(loaded)
      setPrefs(loadedPrefs)
    })()
    return () => {
      cancelled = true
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

  const ready = pairing !== undefined && pairing !== null && prefs !== null

  return { kvStore, pairing: pairing ?? null, prefs, ready, cycleSubtitleMode }
}
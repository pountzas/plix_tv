import type { KeyValueStore } from '../pairing/pairingStore'

export type SubtitlePreferenceMode = 'off' | 'auto' | (string & {})

export type PlaybackPreferences = {
  /** `off`, `auto`, or a language code such as `en`. */
  subtitleMode: SubtitlePreferenceMode
  audioLanguage: string
}

export const PLAYBACK_PREFERENCES_KEY = 'plix.playbackPreferences'

export const DEFAULT_PLAYBACK_PREFERENCES: PlaybackPreferences = {
  subtitleMode: 'off',
  audioLanguage: 'en',
}

export async function loadPlaybackPreferences(
  store: KeyValueStore,
): Promise<PlaybackPreferences> {
  const raw = await store.getItem(PLAYBACK_PREFERENCES_KEY)
  if (raw === null || raw.trim() === '') {
    return { ...DEFAULT_PLAYBACK_PREFERENCES }
  }
  try {
    const parsed = JSON.parse(raw) as Partial<PlaybackPreferences>
    return {
      subtitleMode: parsed.subtitleMode ?? DEFAULT_PLAYBACK_PREFERENCES.subtitleMode,
      audioLanguage: parsed.audioLanguage ?? DEFAULT_PLAYBACK_PREFERENCES.audioLanguage,
    }
  } catch {
    return { ...DEFAULT_PLAYBACK_PREFERENCES }
  }
}

export async function savePlaybackPreferences(
  prefs: PlaybackPreferences,
  store: KeyValueStore,
): Promise<void> {
  await store.setItem(PLAYBACK_PREFERENCES_KEY, JSON.stringify(prefs))
}
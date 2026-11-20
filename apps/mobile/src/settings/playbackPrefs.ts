import type { KeyValueStore } from '../pairing/pairingStore'

export const PLAYBACK_PREFS_KEY = 'plix.playback.prefs'

export type SubtitlePref = 'off' | 'on'

export type PlaybackPrefs = {
  subtitles: SubtitlePref
  audioLanguage: string
}

export const DEFAULT_PLAYBACK_PREFS: PlaybackPrefs = {
  subtitles: 'off',
  audioLanguage: 'en',
}

const AUDIO_LANGUAGE_LABELS: Record<string, string> = {
  en: 'English',
}

export function audioLanguageLabel(code: string): string {
  return AUDIO_LANGUAGE_LABELS[code] ?? code
}

function parsePrefs(raw: string | null): PlaybackPrefs {
  if (raw === null || raw === '') {
    return DEFAULT_PLAYBACK_PREFS
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return DEFAULT_PLAYBACK_PREFS
  }
  if (typeof parsed !== 'object' || parsed === null) {
    return DEFAULT_PLAYBACK_PREFS
  }
  const record = parsed as Partial<PlaybackPrefs>
  const subtitles =
    record.subtitles === 'on' || record.subtitles === 'off'
      ? record.subtitles
      : DEFAULT_PLAYBACK_PREFS.subtitles
  const audioLanguage =
    typeof record.audioLanguage === 'string' && record.audioLanguage.trim() !== ''
      ? record.audioLanguage
      : DEFAULT_PLAYBACK_PREFS.audioLanguage
  return { subtitles, audioLanguage }
}

export async function loadPlaybackPrefs(store: KeyValueStore): Promise<PlaybackPrefs> {
  const raw = await store.getItem(PLAYBACK_PREFS_KEY)
  return parsePrefs(raw)
}

export async function savePlaybackPrefs(
  prefs: PlaybackPrefs,
  store: KeyValueStore,
): Promise<void> {
  await store.setItem(PLAYBACK_PREFS_KEY, JSON.stringify(prefs))
}
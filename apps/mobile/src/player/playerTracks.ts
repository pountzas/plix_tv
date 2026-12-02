export type PlayerAudioTrack = {
  id?: string
  language: string
  label: string
  name?: string
  isDefault?: boolean
}

export type PlayerSubtitleTrack = {
  id?: string
  language: string
  label: string
  name?: string
  isDefault?: boolean
}

const SURROUND_PATTERN = /\b(\d\.\d)\b/i

function shortLanguageCode(language: string): string {
  const normalized = language.trim().toLowerCase()
  if (normalized === 'eng' || normalized.startsWith('en')) {
    return 'EN'
  }
  if (normalized === 'ell' || normalized === 'el' || normalized.startsWith('el')) {
    return 'EL'
  }
  if (normalized.length <= 3) {
    return normalized.toUpperCase()
  }
  return normalized.slice(0, 2).toUpperCase()
}

function surroundHint(track: PlayerAudioTrack): string | null {
  const haystack = `${track.name ?? ''} ${track.label}`.trim()
  const match = haystack.match(SURROUND_PATTERN)
  return match ? match[1] : null
}

export function formatAudioTrackButton(track: PlayerAudioTrack | null): string {
  if (track === null) {
    return 'Audio · —'
  }
  const code = shortLanguageCode(track.language)
  const surround = surroundHint(track)
  return surround !== null ? `Audio · ${code} ${surround}` : `Audio · ${code}`
}

export function formatSubtitleTrackButton(track: PlayerSubtitleTrack | null): string {
  if (track === null) {
    return 'Subs · Off'
  }
  return `Subs · ${shortLanguageCode(track.language)}`
}

export function formatAudioPickerLabel(
  track: PlayerAudioTrack,
  selected: PlayerAudioTrack | null,
): string {
  const title = track.name?.trim() || track.label
  const isSelected =
    selected !== null &&
    (selected.id === track.id ||
      (selected.id === undefined &&
        track.id === undefined &&
        selected.language === track.language &&
        selected.label === track.label))
  return isSelected ? `✓ ${title}` : title
}

export function formatSubtitlePickerLabel(
  track: PlayerSubtitleTrack,
  selected: PlayerSubtitleTrack | null,
): string {
  const title = track.name?.trim() || track.label
  const isSelected =
    selected !== null &&
    (selected.id === track.id ||
      (selected.id === undefined &&
        track.id === undefined &&
        selected.language === track.language &&
        selected.label === track.label))
  return isSelected ? `✓ ${title}` : title
}

function normalizeLanguageToken(value: string): string {
  return value.trim().toLowerCase()
}

export function audioTrackMatchesLanguage(
  track: PlayerAudioTrack,
  preferredLanguage: string,
): boolean {
  const wanted = normalizeLanguageToken(preferredLanguage)
  const lang = normalizeLanguageToken(track.language)
  const label = normalizeLanguageToken(track.label)
  const name = normalizeLanguageToken(track.name ?? '')

  if (wanted === 'english' || wanted === 'en') {
    return lang.startsWith('en') || lang === 'eng' || label.includes('english') || name.includes('english')
  }
  if (wanted === 'greek' || wanted === 'el' || wanted === 'ell') {
    return lang === 'ell' || lang === 'el' || label.includes('greek') || name.includes('greek')
  }

  return (
    lang === wanted ||
    lang.startsWith(`${wanted}-`) ||
    wanted.startsWith(`${lang}-`) ||
    label.includes(wanted) ||
    name.includes(wanted)
  )
}

export function subtitleTrackMatchesLanguage(
  track: PlayerSubtitleTrack,
  preferredLanguage: string,
): boolean {
  return audioTrackMatchesLanguage(track, preferredLanguage)
}

export function pickPreferredAudioTrack(
  tracks: PlayerAudioTrack[],
  preferredLanguage: string,
): PlayerAudioTrack | null {
  if (tracks.length === 0) {
    return null
  }
  const match = tracks.find((track) => audioTrackMatchesLanguage(track, preferredLanguage))
  if (match !== undefined) {
    return match
  }
  const defaultTrack = tracks.find((track) => track.isDefault)
  if (defaultTrack !== undefined) {
    return defaultTrack
  }
  return tracks[0] ?? null
}

export function pickPreferredSubtitleTrack(
  tracks: PlayerSubtitleTrack[],
  subtitleMode: string,
  preferredLanguage: string,
): PlayerSubtitleTrack | null {
  if (subtitleMode === 'off') {
    return null
  }
  if (tracks.length === 0) {
    return null
  }
  const language = subtitleMode === 'auto' ? preferredLanguage : subtitleMode
  const match = tracks.find((track) => subtitleTrackMatchesLanguage(track, language))
  if (match !== undefined) {
    return match
  }
  const defaultTrack = tracks.find((track) => track.isDefault)
  if (defaultTrack !== undefined) {
    return defaultTrack
  }
  return null
}
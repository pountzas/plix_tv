import type { SubtitlePreferenceMode } from '../player/playbackPreferences'

const TOKEN_STATUS_LABEL = 'Token saved securely'

export function serverHeadline(serverName: string, connected: boolean): string {
  const status = connected ? 'Connected' : 'Offline'
  return `${serverName} · ${status} · ${TOKEN_STATUS_LABEL}`
}

export function formatAboutVersion(appVersion: string, apiVersion: string): string {
  return `${appVersion} · API ${apiVersion}`
}

export function subtitleModeLabel(mode: SubtitlePreferenceMode): string {
  if (mode === 'off') {
    return 'Off'
  }
  if (mode === 'auto') {
    return 'Auto'
  }
  return mode.toUpperCase()
}

export function audioLanguageLabel(code: string): string {
  switch (code) {
    case 'en':
      return 'English'
    default:
      return code
  }
}

export const QUALITY_READ_ONLY_LABEL = 'Original'
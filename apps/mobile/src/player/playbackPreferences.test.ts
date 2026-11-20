import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_PLAYBACK_PREFERENCES,
  loadPlaybackPreferences,
  PLAYBACK_PREFERENCES_KEY,
  savePlaybackPreferences,
} from './playbackPreferences'

describe('playbackPreferences', () => {
  const store = {
    getItem: vi.fn(async () => null as string | null),
    setItem: vi.fn(async () => undefined),
  }

  beforeEach(() => {
    store.getItem.mockReset()
    store.setItem.mockReset()
    store.getItem.mockResolvedValue(null)
  })

  it('returns design defaults when nothing is stored', async () => {
    const prefs = await loadPlaybackPreferences(store)
    expect(prefs).toEqual(DEFAULT_PLAYBACK_PREFERENCES)
  })

  it('persists and reloads preferences', async () => {
    await savePlaybackPreferences(
      { subtitleMode: 'en', audioLanguage: 'ell' },
      store,
    )
    expect(store.setItem).toHaveBeenCalledWith(
      PLAYBACK_PREFERENCES_KEY,
      JSON.stringify({ subtitleMode: 'en', audioLanguage: 'ell' }),
    )
    store.getItem.mockResolvedValue(
      JSON.stringify({ subtitleMode: 'en', audioLanguage: 'ell' }),
    )
    const loaded = await loadPlaybackPreferences(store)
    expect(loaded.subtitleMode).toBe('en')
    expect(loaded.audioLanguage).toBe('ell')
  })
})
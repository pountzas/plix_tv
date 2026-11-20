import { beforeEach, expect, test } from 'vitest'
import type { KeyValueStore } from '../pairing/pairingStore'
import {
  DEFAULT_PLAYBACK_PREFS,
  PLAYBACK_PREFS_KEY,
  loadPlaybackPrefs,
  savePlaybackPrefs,
} from './playbackPrefs'

function memoryStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>()
  return {
    data,
    getItem: async (key) => data.get(key) ?? null,
    setItem: async (key, value) => {
      data.set(key, value)
    },
    deleteItem: async (key) => {
      data.delete(key)
    },
  }
}

let store = memoryStore()

beforeEach(() => {
  store = memoryStore()
})

test('loadPlaybackPrefs returns defaults when unset', async () => {
  const prefs = await loadPlaybackPrefs(store)
  expect(prefs).toEqual(DEFAULT_PLAYBACK_PREFS)
})

test('savePlaybackPrefs persists subtitles and audio language', async () => {
  await savePlaybackPrefs(
    { subtitles: 'on', audioLanguage: 'en' },
    store,
  )
  expect(store.data.get(PLAYBACK_PREFS_KEY)).toBe(
    JSON.stringify({ subtitles: 'on', audioLanguage: 'en' }),
  )
  const loaded = await loadPlaybackPrefs(store)
  expect(loaded).toEqual({ subtitles: 'on', audioLanguage: 'en' })
})

test('loadPlaybackPrefs tolerates invalid JSON', async () => {
  await store.setItem(PLAYBACK_PREFS_KEY, 'not-json')
  const prefs = await loadPlaybackPrefs(store)
  expect(prefs).toEqual(DEFAULT_PLAYBACK_PREFS)
})
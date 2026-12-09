import { describe, expect, it } from 'vitest'
import {
  loadWatchOnPreferences,
  saveShowAllServices,
  saveSubscribedProviderIds,
  saveWatchRegion,
  toggleSubscribedProviderId,
} from './watchOnPreferences'
import {
  SHOW_ALL_SERVICES_STORAGE_KEY,
  SUBSCRIBED_PROVIDER_IDS_STORAGE_KEY,
  WATCH_REGION_STORAGE_KEY,
} from './watchOn'

function memoryStore(initial: Record<string, string> = {}) {
  const data = { ...initial }
  return {
    getItem: async (key: string) => data[key] ?? null,
    setItem: async (key: string, value: string) => {
      data[key] = value
    },
  }
}

describe('watchOnPreferences persistence', () => {
  it('round-trips region, ticks, and show all', async () => {
    const store = memoryStore()
    await saveWatchRegion(store, 'de')
    await saveSubscribedProviderIds(store, [8, 119])
    await saveShowAllServices(store, true)
    const prefs = await loadWatchOnPreferences(store)
    expect(prefs).toEqual({
      region: 'DE',
      subscribedProviderIds: [8, 119],
      showAllServices: true,
    })
  })

  it('defaults show all to off when storage is empty', async () => {
    const prefs = await loadWatchOnPreferences(memoryStore())
    expect(prefs.showAllServices).toBe(false)
  })
})

describe('toggleSubscribedProviderId', () => {
  it('adds and removes provider ids', () => {
    expect(toggleSubscribedProviderId([], 8)).toEqual([8])
    expect(toggleSubscribedProviderId([8, 119], 8)).toEqual([119])
  })
})

describe('storage keys', () => {
  it('uses local phone-only keys', () => {
    expect(WATCH_REGION_STORAGE_KEY.startsWith('plix.watch.')).toBe(true)
    expect(SUBSCRIBED_PROVIDER_IDS_STORAGE_KEY.startsWith('plix.watch.')).toBe(true)
    expect(SHOW_ALL_SERVICES_STORAGE_KEY.startsWith('plix.watch.')).toBe(true)
  })
})
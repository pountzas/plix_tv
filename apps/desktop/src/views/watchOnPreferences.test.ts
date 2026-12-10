import { afterEach, describe, expect, it } from 'vitest'
import {
  DESKTOP_SHOW_ALL_SERVICES_KEY,
  DESKTOP_SUBSCRIBED_PROVIDER_IDS_KEY,
  DESKTOP_WATCH_REGION_KEY,
  readWatchOnPreferences,
  toggleSubscribedProviderId,
  writeShowAllServices,
  writeSubscribedProviderIds,
  writeWatchRegion,
} from './watchOnPreferences'

function memoryStorage(initial: Record<string, string> = {}): Storage {
  const data = { ...initial }
  return {
    get length() {
      return Object.keys(data).length
    },
    clear() {
      Object.keys(data).forEach((key) => {
        Reflect.deleteProperty(data, key)
      })
    },
    getItem(key: string) {
      return data[key] ?? null
    },
    key(index: number) {
      return Object.keys(data)[index] ?? null
    },
    removeItem(key: string) {
      Reflect.deleteProperty(data, key)
    },
    setItem(key: string, value: string) {
      data[key] = value
    },
  }
}

describe('watchOnPreferences persistence', () => {
  afterEach(() => {
    if (typeof globalThis.localStorage !== 'undefined') {
      globalThis.localStorage.clear()
    }
  })

  it('round-trips region, ticks, and show all', () => {
    const storage = memoryStorage()
    writeWatchRegion('de', storage)
    writeSubscribedProviderIds(new Set([8, 119]), storage)
    writeShowAllServices(true, storage)
    expect(readWatchOnPreferences(storage)).toEqual({
      region: 'DE',
      subscribedProviderIds: new Set([8, 119]),
      showAllServices: true,
    })
  })

  it('defaults show all to off when storage is empty', () => {
    expect(readWatchOnPreferences(memoryStorage()).showAllServices).toBe(false)
  })
})

describe('toggleSubscribedProviderId', () => {
  it('adds and removes provider ids', () => {
    expect(toggleSubscribedProviderId(new Set(), 8)).toEqual(new Set([8]))
    expect(toggleSubscribedProviderId(new Set([8, 119]), 8)).toEqual(new Set([119]))
  })
})

describe('storage keys', () => {
  it('uses desktop-only keys', () => {
    expect(DESKTOP_WATCH_REGION_KEY.startsWith('plix.desktop.')).toBe(true)
    expect(DESKTOP_SUBSCRIBED_PROVIDER_IDS_KEY.startsWith('plix.desktop.')).toBe(
      true,
    )
    expect(DESKTOP_SHOW_ALL_SERVICES_KEY.startsWith('plix.desktop.')).toBe(true)
  })
})
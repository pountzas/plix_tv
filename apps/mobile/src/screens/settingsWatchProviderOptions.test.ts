import { describe, expect, it } from 'vitest'
import type { WatchProviderDto } from '../api/types'
import {
  fallbackSettingsProviderOptions,
  mergeSettingsProviderOptions,
} from './settingsWatchProviderOptions'

const cosmote: WatchProviderDto = {
  providerId: 531,
  name: 'Cosmote TV',
  monetization: 'flatrate',
  displayPriority: 1,
  logoUrl: null,
}

describe('mergeSettingsProviderOptions', () => {
  it('unions server providers with static fallback', () => {
    const merged = mergeSettingsProviderOptions([cosmote], [
      { providerId: 8, name: 'Netflix' },
    ])
    expect(merged.map((entry) => entry.providerId).sort((a, b) => a - b)).toEqual([
      8, 531,
    ])
  })
})

describe('fallbackSettingsProviderOptions', () => {
  it('includes major map providers and Greek TMDB ids', () => {
    const fallback = fallbackSettingsProviderOptions()
    const ids = new Set(fallback.map((entry) => entry.providerId))
    expect(ids.has(8)).toBe(true)
    expect(ids.has(531)).toBe(true)
    expect(ids.has(1904)).toBe(true)
  })
})
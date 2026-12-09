import { describe, expect, it } from 'vitest'
import type { WatchProviderDto } from '../api/types'
import {
  DEFAULT_WATCH_ON_PREFERENCES,
  type WatchOnPreferences,
} from './watchOnPreferences'
import { filterVisibleWatchProviders, justWatchLinkUrl } from './watchOnProviders'

const netflix: WatchProviderDto = {
  providerId: 8,
  name: 'Netflix',
  logoUrl: '/images/netflix',
  monetization: 'flatrate',
  displayPriority: 2,
}

const prime: WatchProviderDto = {
  providerId: 119,
  name: 'Prime Video',
  logoUrl: '/images/prime',
  monetization: 'flatrate',
  displayPriority: 1,
}

const rent = {
  providerId: 2,
  name: 'Apple TV',
  logoUrl: null,
  monetization: 'rent',
  displayPriority: 0,
} as unknown as WatchProviderDto

function prefs(
  overrides: Partial<WatchOnPreferences> = {},
): WatchOnPreferences {
  return {
    ...DEFAULT_WATCH_ON_PREFERENCES,
    subscribedProviderIds: new Set(overrides.subscribedProviderIds),
    ...overrides,
  }
}

describe('filterVisibleWatchProviders', () => {
  it('drops rent and buy monetization types', () => {
    const visible = filterVisibleWatchProviders(
      [netflix, rent],
      DEFAULT_WATCH_ON_PREFERENCES,
    )
    expect(visible).toEqual([netflix])
  })

  it('shows the full allowed list when there are no subscription ticks', () => {
    const visible = filterVisibleWatchProviders(
      [netflix, prime],
      DEFAULT_WATCH_ON_PREFERENCES,
    )
    expect(visible.map((entry) => entry.name)).toEqual(['Prime Video', 'Netflix'])
  })

  it('hides unticked providers when ticks exist and Show all is off', () => {
    const visible = filterVisibleWatchProviders([netflix, prime], prefs({
      subscribedProviderIds: new Set([8]),
      showAllServices: false,
    }))
    expect(visible.map((entry) => entry.name)).toEqual(['Netflix'])
  })

  it('shows ticked providers first when Show all is on', () => {
    const visible = filterVisibleWatchProviders([netflix, prime], prefs({
      subscribedProviderIds: new Set([119]),
      showAllServices: true,
    }))
    expect(visible.map((entry) => entry.name)).toEqual(['Prime Video', 'Netflix'])
  })
})

describe('justWatchLinkUrl', () => {
  it('uses the API justwatchUrl when present', () => {
    expect(
      justWatchLinkUrl('GR', 'https://www.justwatch.com/gr/movie/heat'),
    ).toBe('https://www.justwatch.com/gr/movie/heat')
  })

  it('falls back to a regional JustWatch homepage', () => {
    expect(justWatchLinkUrl('GR', null)).toBe('https://www.justwatch.com/gr')
  })
})
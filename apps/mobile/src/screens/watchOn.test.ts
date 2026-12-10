import { describe, expect, it } from 'vitest'
import type { WatchProviderDto } from '../api/types'
import {
  DEFAULT_WATCH_REGION,
  filterAllowedProviders,
  parseSubscribedProviderIds,
  parseWatchRegion,
  resolveJustWatchUrl,
  shouldShowWatchOnRow,
  sortWatchProviders,
  visibleWatchProviders,
} from './watchOn'

const netflix: WatchProviderDto = {
  providerId: 8,
  name: 'Netflix',
  monetization: 'flatrate',
  displayPriority: 2,
  logoUrl: '/images/watch-provider:8',
}

const prime: WatchProviderDto = {
  providerId: 119,
  name: 'Prime Video',
  monetization: 'flatrate',
  displayPriority: 1,
  logoUrl: '/images/watch-provider:119',
}

const rent = {
  providerId: 2,
  name: 'Apple TV',
  monetization: 'rent',
  displayPriority: 0,
  logoUrl: null,
} as unknown as WatchProviderDto

describe('visibleWatchProviders', () => {
  it('drops rent and buy monetization types', () => {
    const visible = visibleWatchProviders([netflix, rent, prime], {
      subscribedProviderIds: [],
      showAllServices: false,
    })
    expect(visible.map((entry) => entry.name)).toEqual(['Prime Video', 'Netflix'])
  })

  it('hides unticked providers when ticks exist and show all is off', () => {
    const visible = visibleWatchProviders([netflix, prime], {
      subscribedProviderIds: [8],
      showAllServices: false,
    })
    expect(visible.map((entry) => entry.providerId)).toEqual([8])
  })

  it('shows all allowed providers when show all is on, with ticked first', () => {
    const visible = visibleWatchProviders([netflix, prime], {
      subscribedProviderIds: [8],
      showAllServices: true,
    })
    expect(visible.map((entry) => entry.providerId)).toEqual([8, 119])
  })

  it('shows the full allowed list when there are no ticks yet', () => {
    const visible = visibleWatchProviders([netflix, prime], {
      subscribedProviderIds: [],
      showAllServices: false,
    })
    expect(visible).toHaveLength(2)
  })
})

describe('sortWatchProviders', () => {
  it('orders ticked providers before others then by display priority', () => {
    const sorted = sortWatchProviders([netflix, prime], [8])
    expect(sorted.map((entry) => entry.providerId)).toEqual([8, 119])
  })
})

describe('filterAllowedProviders', () => {
  it('keeps flatrate, ads, and free only', () => {
    const free: WatchProviderDto = {
      providerId: 332,
      name: 'Freevee',
      monetization: 'free',
      displayPriority: 5,
      logoUrl: null,
    }
    const ads: WatchProviderDto = {
      providerId: 73,
      name: 'Tubi',
      monetization: 'ads',
      displayPriority: 4,
      logoUrl: null,
    }
    expect(filterAllowedProviders([netflix, free, ads, rent]).map((p) => p.monetization)).toEqual([
      'flatrate',
      'free',
      'ads',
    ])
  })
})

describe('shouldShowWatchOnRow', () => {
  it('is false for an empty provider list', () => {
    expect(shouldShowWatchOnRow([])).toBe(false)
  })

  it('is true when at least one provider remains', () => {
    expect(shouldShowWatchOnRow([netflix])).toBe(true)
  })
})

describe('resolveJustWatchUrl', () => {
  it('uses justwatchUrl from the API when present', () => {
    expect(
      resolveJustWatchUrl({
        region: 'GR',
        justwatchUrl: 'https://www.justwatch.com/gr/movie/heat',
      }),
    ).toBe('https://www.justwatch.com/gr/movie/heat')
  })

  it('falls back to a regional homepage when justwatchUrl is missing', () => {
    expect(resolveJustWatchUrl({ region: 'DE', justwatchUrl: null })).toBe(
      'https://www.justwatch.com/de',
    )
  })
})

describe('watch region prefs', () => {
  it('defaults to GR when storage is empty', () => {
    expect(parseWatchRegion(null)).toBe(DEFAULT_WATCH_REGION)
  })

  it('parses subscribed provider ids JSON', () => {
    expect(parseSubscribedProviderIds('[8,119]')).toEqual([8, 119])
    expect(parseSubscribedProviderIds('not-json')).toEqual([])
  })
})
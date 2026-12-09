import { describe, expect, it } from 'vitest'
import {
  filterWatchRegions,
  SETTINGS_WATCH_REGIONS,
  watchRegionDisplayName,
} from './settingsWatchRegions'

describe('filterWatchRegions', () => {
  it('finds Greece by code or name', () => {
    expect(filterWatchRegions('GR').map((entry) => entry.code)).toEqual(['GR'])
    expect(filterWatchRegions('greece').map((entry) => entry.code)).toEqual(['GR'])
  })

  it('returns every region when search is empty', () => {
    expect(filterWatchRegions('')).toHaveLength(SETTINGS_WATCH_REGIONS.length)
  })
})

describe('watchRegionDisplayName', () => {
  it('resolves GR to Greece', () => {
    expect(watchRegionDisplayName('GR')).toBe('Greece')
  })
})
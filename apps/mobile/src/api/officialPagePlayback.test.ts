import { describe, expect, it } from 'vitest'
import {
  assertHttpsOfficialUrl,
  excludeOfficialPageFromLibraryContinueWatching,
  filterGreekFreeTvContinueWatching,
  greekCatalogVisibleForWatchRegion,
  isOfficialPageMediaId,
  playbackIntentForMedia,
} from './officialPagePlayback'

describe('officialPagePlayback', () => {
  it('detects official-page ids and watch region', () => {
    expect(isOfficialPageMediaId('gftv:x')).toBe(true)
    expect(greekCatalogVisibleForWatchRegion('US')).toBe(false)
  })

  it('never maps official titles to local playback when region is GR', () => {
    expect(playbackIntentForMedia('gftv:1', 'GR')).toBe('officialBrowser')
    expect(playbackIntentForMedia('episode:1', 'GR')).toBe('local')
    expect(playbackIntentForMedia('gftv:1', 'FR')).toBe('local')
  })

  it('requires https for official URLs', () => {
    expect(assertHttpsOfficialUrl('https://open.tv/1')).toContain('https://')
    expect(() => assertHttpsOfficialUrl('ftp://x')).toThrow()
  })

  it('filters continue watching rows', () => {
    const rows = [
      { mediaId: 'gftv:a' },
      { mediaId: 'movie:b' },
    ]
    expect(filterGreekFreeTvContinueWatching(rows)).toHaveLength(1)
    expect(excludeOfficialPageFromLibraryContinueWatching(rows)).toHaveLength(1)
  })
})
import { describe, expect, it } from 'vitest'
import {
  assertHttpsOfficialUrl,
  excludeOfficialPageFromLibraryContinueWatching,
  filterGreekFreeTvContinueWatching,
  greekCatalogVisibleForWatchRegion,
  greekFreeTvBrowseSubtitle,
  greekFreeTvSectionLabel,
  isOfficialPageMediaId,
  officialContinueEpisodeLine,
  officialPlayButtonLabel,
  playbackIntentForMedia,
  shouldHideGreekFreeTvSection,
} from './officialPagePlayback'

describe('officialPagePlayback', () => {
  it('detects Greek free TV media ids', () => {
    expect(isOfficialPageMediaId('gftv:abc')).toBe(true)
    expect(isOfficialPageMediaId('movie:1')).toBe(false)
  })

  it('hides the catalog outside GR', () => {
    expect(greekCatalogVisibleForWatchRegion('GR')).toBe(true)
    expect(greekCatalogVisibleForWatchRegion('gr')).toBe(true)
    expect(greekCatalogVisibleForWatchRegion('')).toBe(true)
    expect(greekCatalogVisibleForWatchRegion('US')).toBe(false)
    expect(shouldHideGreekFreeTvSection('DE')).toBe(true)
  })

  it('routes official titles to the browser instead of local playback', () => {
    expect(
      playbackIntentForMedia('gftv:deadbeef', 'GR'),
    ).toBe('officialBrowser')
    expect(playbackIntentForMedia('movie:1', 'GR')).toBe('local')
    expect(playbackIntentForMedia('gftv:deadbeef', 'US')).toBe('local')
  })

  it('only allows https official URLs', () => {
    expect(assertHttpsOfficialUrl('https://www.ertflix.gr/vod/x')).toBe(
      'https://www.ertflix.gr/vod/x',
    )
    expect(() => assertHttpsOfficialUrl('http://example.com')).toThrow(
      /https/i,
    )
  })

  it('labels the section, browse copy, and channel play CTAs', () => {
    expect(greekFreeTvSectionLabel('en-US')).toBe('Greek free TV')
    expect(greekFreeTvSectionLabel('el-GR')).toBe('Δωρεάν ελληνική TV')
    expect(greekFreeTvBrowseSubtitle()).toMatch(/official channel pages/)
    expect(officialPlayButtonLabel('mega')).toBe('Play in the system browser')
    expect(
      officialPlayButtonLabel('mega', 'https://www.megatv.com/show/x'),
    ).toBe('Play on megatv.com')
    expect(officialPlayButtonLabel('ertflix')).toBe('Open on ertflix.gr')
    expect(
      officialContinueEpisodeLine({
        showTitle: 'Show',
        seasonNumber: 3,
        episodeNumber: 12,
      }),
    ).toBe('Show · S3 · E12')
    expect(
      officialContinueEpisodeLine({ seasonNumber: 1, episodeNumber: 2 }),
    ).toBe('S1 · E2')
    expect(officialContinueEpisodeLine({})).toBeNull()
  })

  it('splits continue watching rows for the Greek section', () => {
    const items = [
      { mediaId: 'movie:1', title: 'Local' },
      { mediaId: 'gftv:abc', title: 'ERT' },
    ]
    expect(filterGreekFreeTvContinueWatching(items)).toEqual([items[1]])
    expect(excludeOfficialPageFromLibraryContinueWatching(items)).toEqual([
      items[0],
    ])
  })
})
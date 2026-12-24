import { describe, expect, it } from 'vitest'
import {
  distinctChannelCount,
  filterChipLabel,
  greekFreeTvShowsHeading,
} from './greekFreeTvBrowse'

describe('greekFreeTvBrowse', () => {
  it('labels the all-channels filter chip', () => {
    expect(filterChipLabel('all')).toBe('All channels')
    expect(filterChipLabel('mega')).toBe('Mega')
  })

  it('formats the Shows catalog heading with counts', () => {
    expect(greekFreeTvShowsHeading(142, 7)).toBe('142 shows · 7 channels')
  })

  it('counts distinct channels in the catalog', () => {
    expect(
      distinctChannelCount([
        {
          id: 'gftv:a',
          libraryId: 'lib',
          channelId: 'mega',
          title: 'A',
          officialPageUrl: 'https://www.megatv.com/a',
          watched: false,
        },
        {
          id: 'gftv:b',
          libraryId: 'lib',
          channelId: 'alpha',
          title: 'B',
          officialPageUrl: 'https://www.alphatv.gr/b',
          watched: false,
        },
        {
          id: 'gftv:c',
          libraryId: 'lib',
          channelId: 'mega',
          title: 'C',
          officialPageUrl: 'https://www.megatv.com/c',
          watched: false,
        },
      ]),
    ).toBe(2)
  })
})
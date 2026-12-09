import { describe, expect, it, vi } from 'vitest'
import type { PlixClient } from '../api/types'
import { fetchSettingsWatchProviders } from './settingsWatchProviderFetch'

describe('fetchSettingsWatchProviders', () => {
  it('returns allowed providers from the first movie probe', async () => {
    const client: PlixClient = {
      listMovies: vi.fn().mockResolvedValue([{ id: 'm-1', title: 'Heat', year: 1995, libraryId: 'lib' }]),
      getMovieWatchProviders: vi.fn().mockResolvedValue({
        region: 'GR',
        providers: [
          {
            providerId: 8,
            name: 'Netflix',
            monetization: 'flatrate',
            displayPriority: 1,
            logoUrl: null,
          },
          {
            providerId: 2,
            name: 'Apple TV',
            monetization: 'rent',
            displayPriority: 0,
            logoUrl: null,
          },
        ],
      }),
    } as unknown as PlixClient
    const providers = await fetchSettingsWatchProviders(client, 'GR')
    expect(providers.map((entry) => entry.providerId)).toEqual([8])
  })
})
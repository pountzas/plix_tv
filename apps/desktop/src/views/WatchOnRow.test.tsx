import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PlixClient, WatchProvidersDto } from '../api/types'
import { TMDB_ATTRIBUTION, WatchOnRow } from './WatchOnRow'

const providersPayload: WatchProvidersDto = {
  region: 'GR',
  tmdbWatchUrl: 'https://www.themoviedb.org/movie/949-watch?locale=GR',
  justwatchUrl: 'https://www.justwatch.com/gr/movie/heat',
  providers: [
    {
      providerId: 8,
      name: 'Netflix',
      logoUrl: '/images/netflix',
      monetization: 'flatrate',
      displayPriority: 1,
    },
    {
      providerId: 350,
      name: 'Apple TV+',
      logoUrl: null,
      monetization: 'flatrate',
      displayPriority: 2,
    },
  ],
}

function renderRow(
  client: PlixClient,
  openExternal = vi.fn().mockResolvedValue(undefined),
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return {
    openExternal,
    ...render(
      <QueryClientProvider client={queryClient}>
        <WatchOnRow
          catalog="movie"
          catalogId="movie-heat"
          client={client}
          baseUrl="http://127.0.0.1:32400"
          openExternal={openExternal}
        />
      </QueryClientProvider>,
    ),
  }
}

describe('WatchOnRow', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('hides the row when the provider list is empty', async () => {
    const client: PlixClient = {
      getMovieWatchProviders: vi.fn().mockResolvedValue({
        region: 'GR',
        providers: [],
      }),
    } as unknown as PlixClient

    renderRow(client)

    await waitFor(() => {
      expect(client.getMovieWatchProviders).toHaveBeenCalled()
    })
    expect(screen.queryByRole('heading', { name: 'Watch on' })).toBeNull()
  })

  it('shows providers, JustWatch, and TMDB attribution', async () => {
    const client: PlixClient = {
      getMovieWatchProviders: vi.fn().mockResolvedValue(providersPayload),
    } as unknown as PlixClient

    renderRow(client)

    expect(await screen.findByRole('heading', { name: 'Watch on' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'JustWatch' })).toBeTruthy()
    expect(screen.getByText(TMDB_ATTRIBUTION)).toBeTruthy()
    expect(screen.getByRole('button', { name: /Netflix/i })).toBeTruthy()
  })

  it('opens the resolver URL in the system browser instead of local playback', async () => {
    const createPlaybackSession = vi.fn()
    const getMovieWatchProviders = vi.fn().mockResolvedValue(providersPayload)
    const openExternal = vi.fn().mockResolvedValue(undefined)
    const client = {
      getMovieWatchProviders,
      createPlaybackSession,
    } as unknown as PlixClient

    renderRow(client, openExternal)

    fireEvent.click(
      await screen.findByRole('button', { name: /Open Netflix in your browser/i }),
    )

    await waitFor(() => {
      expect(openExternal).toHaveBeenCalledWith(
        'https://www.themoviedb.org/movie/949-watch?locale=GR',
      )
      expect(createPlaybackSession).not.toHaveBeenCalled()
    })
  })

  it('passes the local watch region to the API client', async () => {
    const getMovieWatchProviders = vi.fn().mockResolvedValue(providersPayload)
    const client = { getMovieWatchProviders } as unknown as PlixClient

    renderRow(client)

    await waitFor(() => {
      expect(getMovieWatchProviders).toHaveBeenCalledWith('movie-heat', 'GR')
    })
  })
})
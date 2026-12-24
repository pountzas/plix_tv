import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { PlixClient } from '../api/types'
import { useLibraryMoviesQueries } from './useLibraryMoviesQueries'

function wrapper(queryClient: QueryClient) {
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  )
}

describe('useLibraryMoviesQueries', () => {
  it('excludes official-page rows from continue watching', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    const client = {
      listLibraries: vi.fn().mockResolvedValue([]),
      listMovies: vi.fn().mockResolvedValue([]),
      getContinueWatching: vi.fn().mockResolvedValue([
        {
          mediaId: 'movie-1',
          mediaKind: 'movie',
          title: 'Local film',
          positionMs: 1000,
        },
        {
          mediaId: 'gftv:heritage',
          mediaKind: 'movie',
          title: 'Heritage',
          progressMode: 'opened',
        },
      ]),
    } as unknown as PlixClient

    const { result } = renderHook(
      () => useLibraryMoviesQueries(client, '', 'title-asc'),
      { wrapper: wrapper(queryClient) },
    )

    await waitFor(() => {
      expect(result.current.continueItems).toEqual([
        {
          mediaId: 'movie-1',
          mediaKind: 'movie',
          title: 'Local film',
          positionMs: 1000,
        },
      ])
    })
  })
})
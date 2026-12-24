import { useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { excludeOfficialPageFromLibraryContinueWatching } from '../api/officialPagePlayback'
import type { PlixClient } from '../api/types'
import { browseMovies, type MovieSort } from './movieBrowse'

export function useLibraryMoviesQueries(
  client: PlixClient,
  search: string,
  sort: MovieSort,
) {
  const librariesQuery = useQuery({
    queryKey: ['libraries'],
    queryFn: () => client.listLibraries(),
  })

  const moviesQuery = useQuery({
    queryKey: ['movies'],
    queryFn: () => client.listMovies(),
  })

  const continueQuery = useQuery({
    queryKey: ['continue-watching'],
    queryFn: () => client.getContinueWatching(),
  })

  const moviesLibrary = useMemo(
    () =>
      (librariesQuery.data ?? []).find((library) => library.kind === 'movies'),
    [librariesQuery.data],
  )

  const movieYearById = useMemo(() => {
    const map = new Map<string, number | null>()
    for (const movie of moviesQuery.data ?? []) {
      map.set(movie.id, movie.year)
    }
    return map
  }, [moviesQuery.data])

  const visibleMovies = useMemo(
    () => browseMovies(moviesQuery.data ?? [], search, sort),
    [moviesQuery.data, search, sort],
  )

  const continueItems = excludeOfficialPageFromLibraryContinueWatching(
    continueQuery.data ?? [],
  )

  return {
    moviesLibrary,
    movieYearById,
    visibleMovies,
    continueItems,
    totalMovieCount: moviesQuery.data?.length ?? 0,
    moviesQueryPending: moviesQuery.isPending,
    moviesQueryError: moviesQuery.isError,
    moviesQuerySuccess: moviesQuery.isSuccess,
    showContinue: continueQuery.isSuccess && continueItems.length > 0,
  }
}
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import type { ContinueWatchingItemDto, MovieDto, PlixClient } from '../api/types'
import type { PlayOptions } from '../lib/playback'
import { libraryMoviesHeading } from './libraryCopy'
import {
  useLibraryMovieScanMutation,
  useLibraryResumeMutation,
} from './libraryMovieMutations'
import type { MovieSort } from './movieBrowse'
import { useLibraryMoviesQueries } from './useLibraryMoviesQueries'

export type LibraryMoviesViewModel = {
  baseUrl: string
  search: string
  sort: MovieSort
  setSearch: (value: string) => void
  setSort: (value: MovieSort) => void
  selectedMovie: MovieDto | null
  setSelectedMovie: (movie: MovieDto | null) => void
  libraryHeading: string
  trimmedSearch: string
  visibleMovies: MovieDto[]
  totalMovieCount: number
  moviesQueryPending: boolean
  moviesQueryError: boolean
  moviesQuerySuccess: boolean
  continueItems: ContinueWatchingItemDto[]
  showContinue: boolean
  movieYearById: ReadonlyMap<string, number | null>
  moviesLibraryName: string | null
  moviesLibraryId: string | null
  scanPending: boolean
  resumePending: boolean
  scanLibrary: () => void
  resumeItem: (item: ContinueWatchingItemDto) => void
}

type UseLibraryMoviesViewInput = {
  client: PlixClient
  baseUrl: string
  onPlay?: (streamUrl: string, options?: PlayOptions) => void | Promise<void>
}

export function useLibraryMoviesView({
  client,
  baseUrl,
  onPlay,
}: UseLibraryMoviesViewInput): LibraryMoviesViewModel {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<MovieSort>('title-asc')
  const [selectedMovie, setSelectedMovie] = useState<MovieDto | null>(null)

  const queries = useLibraryMoviesQueries(client, search, sort)
  const scanLibraryMutation = useLibraryMovieScanMutation(client, queryClient)
  const resumeMutation = useLibraryResumeMutation(client, baseUrl, onPlay)

  const trimmedSearch = search.trim()
  const libraryHeading = libraryMoviesHeading(
    queries.moviesLibrary,
    queries.totalMovieCount,
  )

  return {
    baseUrl,
    search,
    sort,
    setSearch,
    setSort,
    selectedMovie,
    setSelectedMovie,
    libraryHeading,
    trimmedSearch,
    visibleMovies: queries.visibleMovies,
    totalMovieCount: queries.totalMovieCount,
    moviesQueryPending: queries.moviesQueryPending,
    moviesQueryError: queries.moviesQueryError,
    moviesQuerySuccess: queries.moviesQuerySuccess,
    continueItems: queries.continueItems,
    showContinue: queries.showContinue,
    movieYearById: queries.movieYearById,
    moviesLibraryName: queries.moviesLibrary?.name ?? null,
    moviesLibraryId: queries.moviesLibrary?.id ?? null,
    scanPending: scanLibraryMutation.isPending,
    resumePending: resumeMutation.isPending,
    scanLibrary: () => {
      const libraryId = queries.moviesLibrary?.id
      if (libraryId != null) {
        scanLibraryMutation.mutate(libraryId)
      }
    },
    resumeItem: (item) => resumeMutation.mutate(item),
  }
}
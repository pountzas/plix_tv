import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import type { ContinueWatchingItemDto, MovieDto, PlixClient } from '../api/types'
import type { PlayOptions } from '../lib/playback'
import { resolvePlayableUrl } from '../lib/playback'
import { ContinuePoster, MoviePoster } from './libraryPosters'
import { isMovieSort, sortLabel } from './librarySort'
import { LibraryMovieStub } from './LibraryMovieStub'
import {
  browseMovies,
  continueWatchingLabel,
  type MovieSort,
} from './movieBrowse'

type LibraryViewProps = {
  client: PlixClient
  baseUrl: string
  onPlay?: (streamUrl: string, options?: PlayOptions) => void | Promise<void>
}

export function LibraryView({ client, baseUrl, onPlay }: LibraryViewProps) {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState<MovieSort>('title-asc')
  const [selectedMovie, setSelectedMovie] = useState<MovieDto | null>(null)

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

  const scanLibraryMutation = useMutation({
    mutationFn: (libraryId: string) => client.scanLibrary(libraryId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['movies'] }),
        queryClient.invalidateQueries({ queryKey: ['continue-watching'] }),
      ])
    },
  })

  const resumeMutation = useMutation({
    mutationFn: async (item: ContinueWatchingItemDto) => {
      const session = await client.createPlaybackSession({
        mediaId: item.mediaId,
        mediaKind: item.mediaKind,
      })
      return { session, item }
    },
    onSuccess: async ({ session, item }) => {
      const absoluteUrl = resolvePlayableUrl(baseUrl, session)
      if (absoluteUrl == null) {
        return
      }
      const options: PlayOptions | undefined =
        item.positionMs > 0 ? { positionMs: item.positionMs } : undefined
      await onPlay?.(absoluteUrl, options)
    },
  })

  const totalMovieCount = moviesQuery.data?.length ?? 0
  const trimmedSearch = search.trim()
  const libraryHeading =
    moviesLibrary != null
      ? `Movies · ${totalMovieCount} ${totalMovieCount === 1 ? 'movie' : 'movies'} · ${moviesLibrary.name} · ${moviesLibrary.path}`
      : `Movies · ${totalMovieCount} ${totalMovieCount === 1 ? 'movie' : 'movies'}`

  if (selectedMovie != null) {
    return (
      <LibraryMovieStub
        movie={selectedMovie}
        onBack={() => setSelectedMovie(null)}
      />
    )
  }

  const continueItems = continueQuery.data ?? []
  const showContinue =
    continueQuery.isSuccess && continueItems.length > 0

  return (
    <section className="app-view library-view" aria-label="Movies">
      <header className="library-toolbar">
        <div className="library-toolbar__heading">
          <h1>{libraryHeading}</h1>
          {trimmedSearch !== '' && moviesQuery.isSuccess ? (
            <p className="library-toolbar__matching">
              {visibleMovies.length} matching
            </p>
          ) : null}
        </div>
        <div className="library-toolbar__actions">
          <label className="library-search shows-search">
            Search movies
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          {moviesLibrary != null ? (
            <button
              type="button"
              className="library-toolbar__scan"
              disabled={scanLibraryMutation.isPending}
              onClick={() => scanLibraryMutation.mutate(moviesLibrary.id)}
            >
              Scan {moviesLibrary.name}
            </button>
          ) : null}
        </div>
      </header>

      {showContinue ? (
        <section className="library-continue" aria-label="Continue watching">
          <h2>Continue watching</h2>
          <ul className="library-continue__list">
            {continueItems.map((item) => (
              <li key={`${item.mediaKind}-${item.mediaId}`}>
                <button
                  type="button"
                  className="shows-grid__card library-continue__card"
                  disabled={resumeMutation.isPending}
                  aria-label={`Resume ${item.mediaKind === 'episode' ? item.showTitle ?? item.title : item.title}`}
                  onClick={() => resumeMutation.mutate(item)}
                >
                  <ContinuePoster item={item} baseUrl={baseUrl} />
                  <span className="library-continue__label">
                    {continueWatchingLabel(item, movieYearById)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <header className="library-grid__heading">
        <h2>All movies · Sort: {sortLabel(sort)}</h2>
        <label className="library-sort shows-search">
          Sort movies
          <select
            value={sort}
            onChange={(event) => {
              const next = event.target.value
              if (isMovieSort(next)) {
                setSort(next)
              }
            }}
          >
            <option value="title-asc">Title A–Z</option>
            <option value="title-desc">Title Z–A</option>
            <option value="year-desc">Year (newest)</option>
            <option value="year-asc">Year (oldest)</option>
          </select>
        </label>
      </header>

      {moviesQuery.isPending ? <p>Loading movies…</p> : null}
      {moviesQuery.isError ? <p>Failed to load movies</p> : null}

      {moviesQuery.isSuccess && visibleMovies.length === 0 ? (
        <p className="placeholder-copy">
          {trimmedSearch === ''
            ? 'No movies yet. Add a movies library and scan it.'
            : 'No movies match your search.'}
        </p>
      ) : null}

      <ul className="shows-grid">
        {visibleMovies.map((movie) => (
          <li key={movie.id}>
            <button
              type="button"
              className="shows-grid__card"
              aria-label={`Open movie ${movie.title}`}
              onClick={() => setSelectedMovie(movie)}
            >
              <MoviePoster movie={movie} baseUrl={baseUrl} />
              <span className="shows-grid__title">{movie.title}</span>
              {movie.year != null ? (
                <span className="shows-grid__meta">{movie.year}</span>
              ) : null}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
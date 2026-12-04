import type { MovieDto } from '../api/types'
import { MoviePoster } from './libraryPosters'
import { isMovieSort, sortLabel } from './librarySort'
import type { MovieSort } from './movieBrowse'

type LibraryMovieGridProps = {
  baseUrl: string
  sort: MovieSort
  visibleMovies: MovieDto[]
  trimmedSearch: string
  moviesQueryPending: boolean
  moviesQueryError: boolean
  moviesQuerySuccess: boolean
  onSortChange: (sort: MovieSort) => void
  onSelectMovie: (movie: MovieDto) => void
}

export function LibraryMovieGrid({
  baseUrl,
  sort,
  visibleMovies,
  trimmedSearch,
  moviesQueryPending,
  moviesQueryError,
  moviesQuerySuccess,
  onSortChange,
  onSelectMovie,
}: LibraryMovieGridProps) {
  return (
    <>
      <header className="shows-toolbar library-grid__heading">
        <div className="shows-toolbar__heading">
          <h2>All movies · Sort: {sortLabel(sort)}</h2>
        </div>
        <label className="library-sort shows-search">
          Sort movies
          <select
            value={sort}
            onChange={(event) => {
              const next = event.target.value
              if (isMovieSort(next)) {
                onSortChange(next)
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

      {moviesQueryPending ? <p>Loading movies…</p> : null}
      {moviesQueryError ? <p>Failed to load movies</p> : null}

      {moviesQuerySuccess && visibleMovies.length === 0 ? (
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
              onClick={() => { onSelectMovie(movie); }}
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
    </>
  )
}
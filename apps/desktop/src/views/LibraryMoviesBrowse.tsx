import { LibraryContinueRow } from './LibraryContinueRow'
import { LibraryMovieGrid } from './LibraryMovieGrid'
import type { LibraryMoviesViewModel } from './useLibraryMoviesView'

export function LibraryMoviesBrowse({ model }: { model: LibraryMoviesViewModel }) {
  return (
    <section className="app-view library-view" aria-label="Movies">
      <header className="shows-toolbar library-toolbar">
        <div className="shows-toolbar__heading">
          <h1>{model.libraryHeading}</h1>
          {model.trimmedSearch !== '' && model.moviesQuerySuccess ? (
            <p className="shows-toolbar__matching">
              {model.visibleMovies.length} matching
            </p>
          ) : null}
        </div>
        <div className="library-toolbar__actions">
          <label className="library-search shows-search">
            Search movies
            <input
              type="search"
              value={model.search}
              onChange={(event) => { model.setSearch(event.target.value); }}
            />
          </label>
          {model.moviesLibraryName != null ? (
            <>
              <button
                type="button"
                className="library-toolbar__scan"
                disabled={model.scanPending}
                onClick={model.scanLibrary}
              >
                Scan {model.moviesLibraryName}
              </button>
              {model.scanError ? (
                <p role="alert">Scan failed</p>
              ) : null}
            </>
          ) : null}
        </div>
      </header>

      {model.showContinue ? (
        <LibraryContinueRow
          items={model.continueItems}
          baseUrl={model.baseUrl}
          movieYearById={model.movieYearById}
          resumePending={model.resumePending}
          resumeAlertTitle={model.resumeAlertTitle}
          onResume={model.resumeItem}
        />
      ) : null}

      <LibraryMovieGrid
        baseUrl={model.baseUrl}
        sort={model.sort}
        visibleMovies={model.visibleMovies}
        trimmedSearch={model.trimmedSearch}
        moviesQueryPending={model.moviesQueryPending}
        moviesQueryError={model.moviesQueryError}
        moviesQuerySuccess={model.moviesQuerySuccess}
        onSortChange={model.setSort}
        onSelectMovie={model.setSelectedMovie}
      />
    </section>
  )
}
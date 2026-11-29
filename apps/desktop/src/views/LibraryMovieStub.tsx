import type { MovieDto } from '../api/types'

type LibraryMovieStubProps = {
  movie: MovieDto
  onBack: () => void
}

export function LibraryMovieStub({ movie, onBack }: LibraryMovieStubProps) {
  return (
    <section className="app-view" aria-label="Movie detail">
      <button type="button" className="shows-back" onClick={onBack}>
        Back to all movies
      </button>
      <h1>{movie.title}</h1>
      <p className="placeholder-copy">
        Movie details are coming in a future update.
      </p>
    </section>
  )
}
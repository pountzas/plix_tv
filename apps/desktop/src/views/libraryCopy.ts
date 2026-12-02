import type { LibraryDto } from '../api/types'

export function libraryMoviesHeading(
  moviesLibrary: LibraryDto | undefined,
  totalMovieCount: number,
): string {
  const countLabel = `${totalMovieCount} ${totalMovieCount === 1 ? 'movie' : 'movies'}`
  if (moviesLibrary == null) {
    return `Movies · ${countLabel}`
  }
  return `Movies · ${countLabel} · ${moviesLibrary.name} · ${moviesLibrary.path}`
}
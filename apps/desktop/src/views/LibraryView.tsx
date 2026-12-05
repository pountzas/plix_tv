import type { PlixClient } from '../api/types'
import type { PlayOptions } from '../lib/playback'
import { LibraryMusicPlayer } from './LibraryMusicPlayer'
import { LibraryMoviesBrowse } from './LibraryMoviesBrowse'
import { MovieDetailView } from './MovieDetailView'
import { useLibraryMoviesView } from './useLibraryMoviesView'

type LibraryViewProps = {
  client: PlixClient
  baseUrl: string
  onPlay?: (streamUrl: string, options?: PlayOptions) => void | Promise<void>
}

export function LibraryView({ client, baseUrl, onPlay }: LibraryViewProps) {
  const model = useLibraryMoviesView({ client, baseUrl })

  if (model.selectedMovie != null) {
    return (
      <MovieDetailView
        movieId={model.selectedMovie.id}
        libraryName={model.moviesLibraryName}
        client={client}
        baseUrl={baseUrl}
        onPlay={onPlay}
        onBack={() => { model.setSelectedMovie(null); }}
      />
    )
  }

  return (
    <>
      <LibraryMoviesBrowse model={model} />
      <LibraryMusicPlayer client={client} baseUrl={baseUrl} />
    </>
  )
}
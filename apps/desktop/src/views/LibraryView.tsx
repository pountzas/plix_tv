import type { PlixClient } from '../api/types'
import { LibraryMovieStub } from './LibraryMovieStub'
import { LibraryMusicPlayer } from './LibraryMusicPlayer'
import { LibraryMoviesBrowse } from './LibraryMoviesBrowse'
import { useLibraryMoviesView } from './useLibraryMoviesView'

type LibraryViewProps = {
  client: PlixClient
  baseUrl: string
}

export function LibraryView({ client, baseUrl }: LibraryViewProps) {
  const model = useLibraryMoviesView({ client, baseUrl })

  if (model.selectedMovie != null) {
    return (
      <LibraryMovieStub
        movie={model.selectedMovie}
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
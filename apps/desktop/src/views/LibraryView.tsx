import type { PlixClient } from '../api/types'
import type { PlayOptions } from '../lib/playback'
import { LibraryMovieStub } from './LibraryMovieStub'
import { LibraryMusicPlayer } from './LibraryMusicPlayer'
import { LibraryMoviesBrowse } from './LibraryMoviesBrowse'
import { useLibraryMoviesView } from './useLibraryMoviesView'

type LibraryViewProps = {
  client: PlixClient
  baseUrl: string
  onPlay?: (streamUrl: string, options?: PlayOptions) => void | Promise<void>
}

export function LibraryView({ client, baseUrl, onPlay }: LibraryViewProps) {
  const model = useLibraryMoviesView({ client, baseUrl, onPlay })

  if (model.selectedMovie != null) {
    return (
      <LibraryMovieStub
        movie={model.selectedMovie}
        onBack={() => model.setSelectedMovie(null)}
      />
    )
  }

  return (
    <>
      <LibraryMoviesBrowse model={model} />
      <LibraryMusicPlayer client={client} baseUrl={baseUrl} onPlay={onPlay} />
    </>
  )
}
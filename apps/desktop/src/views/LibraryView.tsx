import { useMutation, useQuery } from '@tanstack/react-query'
import type { PlixClient } from '../api/types'
import { resolvePlayableUrl } from '../lib/playback'
import { joinStreamUrl } from '../lib/urls'
import { EmbeddedVideoSurface } from '../player/EmbeddedVideoSurface'
import { usePlayerChromeStore } from '../stores/playerChromeStore'

export type LibraryViewProps = {
  client: PlixClient
  baseUrl: string
  onPlay?: (streamUrl: string) => void
}

export function LibraryView({ client, baseUrl, onPlay }: LibraryViewProps) {
  const streamUrl = usePlayerChromeStore((state) => state.streamUrl)
  const setStreamUrl = usePlayerChromeStore((state) => state.setStreamUrl)

  const moviesQuery = useQuery({
    queryKey: ['movies'],
    queryFn: () => client.listMovies(),
  })

  const tracksQuery = useQuery({
    queryKey: ['tracks'],
    queryFn: () => client.listTracks(),
  })

  const playMutation = useMutation({
    mutationFn: async (mediaId: string) => {
      const session = await client.createPlaybackSession({
        mediaId,
        mediaKind: 'movie',
      })
      return session
    },
    onSuccess: (session) => {
      const absoluteUrl = resolvePlayableUrl(baseUrl, session)
      if (absoluteUrl == null) {
        setStreamUrl(null)
        return
      }
      setStreamUrl(absoluteUrl)
      onPlay?.(absoluteUrl)
    },
  })

  return (
  <>
    <section className="app-view" aria-label="Movies">
      <h1>Movies</h1>
      {moviesQuery.isPending ? <p>Loading movies…</p> : null}
      {moviesQuery.isError ? <p>Failed to load movies</p> : null}
      <ul className="movie-grid">
        {(moviesQuery.data ?? []).map((movie) => (
          <li key={movie.id}>
            {movie.posterUrl != null ? (
              <img
                src={joinStreamUrl(baseUrl, movie.posterUrl)}
                alt={movie.title}
              />
            ) : null}
            <span>{movie.title}</span>
            {movie.year != null ? <span> ({movie.year})</span> : null}
            <button
              type="button"
              onClick={() => playMutation.mutate(movie.id)}
            >
              Play {movie.title}
            </button>
          </li>
        ))}
      </ul>
    </section>

    <section className="app-view" aria-label="Music">
      <h2>Music</h2>
      <ul className="track-list">
        {(tracksQuery.data ?? []).map((track) => (
          <li key={track.id}>
            <span>{track.title}</span>
            <button
              type="button"
              onClick={() => playMutation.mutate(track.id)}
            >
              Play {track.title}
            </button>
          </li>
        ))}
      </ul>
    </section>

    <section className="app-view" aria-label="Player">
      <h2>Player</h2>
      {streamUrl == null ? (
        <p>No stream selected</p>
      ) : (
        <>
          <EmbeddedVideoSurface streamUrl={streamUrl} />
          <p className="player-stream-label">Playing: {streamUrl}</p>
          <button
            type="button"
            onClick={() => {
              setStreamUrl(null)
            }}
          >
            Stop
          </button>
        </>
      )}
    </section>
  </>
  )
}
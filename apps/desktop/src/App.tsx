import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { createClient } from './api/client'
import type {
  LibraryKindDto,
  PlaybackModeDto,
  PlaybackSessionResponse,
  PlixClient,
} from './api/types'
import { MEDIA_SERVER_BASE_URL } from './config/mediaServer'
import { usePlayerChromeStore } from './stores/playerChromeStore'
import './App.css'

export type AppProps = {
  client?: PlixClient
  onPlay?: (streamUrl: string) => void
  onLanEnabledChange?: (enabled: boolean) => void | Promise<void>
  initialLanEnabled?: boolean
  baseUrl?: string
}

function isLibraryKind(value: string): value is LibraryKindDto {
  return value === 'movies' || value === 'tv' || value === 'music'
}

function joinStreamUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/$/, '')}${path.startsWith('/') ? path : `/${path}`}`
}

function resolvePlayableUrl(
  baseUrl: string,
  session: PlaybackSessionResponse,
): string | null {
  const mode: PlaybackModeDto = session.mode
  switch (mode) {
    case 'direct_play':
    case 'transcode':
    case 'remux':
      return session.url == null ? null : joinStreamUrl(baseUrl, session.url)
    case 'unavailable':
      return null
    default: {
      const _exhaustive: never = mode
      return _exhaustive
    }
  }
}

export function App({
  client,
  onPlay,
  onLanEnabledChange,
  initialLanEnabled = false,
  baseUrl = MEDIA_SERVER_BASE_URL,
}: AppProps) {
  const plixClient = client ?? createClient(baseUrl)
  const queryClient = useQueryClient()
  const streamUrl = usePlayerChromeStore((state) => state.streamUrl)
  const setStreamUrl = usePlayerChromeStore((state) => state.setStreamUrl)
  const [name, setName] = useState('')
  const [path, setPath] = useState('')
  const [kind, setKind] = useState<LibraryKindDto>('movies')
  const [lanEnabled, setLanEnabled] = useState(initialLanEnabled)
  const [pairingPin, setPairingPin] = useState<string | null>(null)

  const librariesQuery = useQuery({
    queryKey: ['libraries'],
    queryFn: () => plixClient.listLibraries(),
  })

  const moviesQuery = useQuery({
    queryKey: ['movies'],
    queryFn: () => plixClient.listMovies(),
  })

  const tracksQuery = useQuery({
    queryKey: ['tracks'],
    queryFn: () => plixClient.listTracks(),
  })

  const scanLibraryMutation = useMutation({
    mutationFn: (libraryId: string) => plixClient.scanLibrary(libraryId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['movies'] }),
        queryClient.invalidateQueries({ queryKey: ['tracks'] }),
      ])
    },
  })

  const createLibraryMutation = useMutation({
    mutationFn: () =>
      plixClient.createLibrary({
        name,
        kind,
        path,
      }),
    onSuccess: async () => {
      setName('')
      setPath('')
      setKind('movies')
      await queryClient.invalidateQueries({ queryKey: ['libraries'] })
    },
  })

  const playMutation = useMutation({
    mutationFn: async (mediaId: string) => {
      const session = await plixClient.createPlaybackSession({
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

  const showPinMutation = useMutation({
    mutationFn: () => plixClient.startPairing(),
    onSuccess: (result) => {
      setPairingPin(result.pin)
    },
  })

  return (
    <main className="browse">
      <h1>Plix TV</h1>

      <section aria-label="Settings">
        <h2>Settings</h2>
        <label>
          <input
            type="checkbox"
            checked={lanEnabled}
            onChange={(event) => {
              const enabled = event.target.checked
              setLanEnabled(enabled)
              void onLanEnabledChange?.(enabled)
            }}
          />{' '}
          LAN access
        </label>
        <div className="settings-pin">
          <button
            type="button"
            onClick={() => showPinMutation.mutate()}
            disabled={!lanEnabled || showPinMutation.isPending}
          >
            Show PIN
          </button>
          {pairingPin != null ? <p aria-label="Pairing PIN">{pairingPin}</p> : null}
          {showPinMutation.isError ? <p>Failed to start pairing</p> : null}
        </div>
      </section>

      <section aria-label="Libraries">
        <h2>Libraries</h2>
        <form
          className="library-form"
          onSubmit={(event) => {
            event.preventDefault()
            createLibraryMutation.mutate()
          }}
        >
          <label>
            Name
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
            />
          </label>
          <label>
            Path
            <input
              value={path}
              onChange={(event) => setPath(event.target.value)}
              required
            />
          </label>
          <label>
            Kind
            <select
              value={kind}
              onChange={(event) => {
                const next = event.target.value
                if (isLibraryKind(next)) {
                  setKind(next)
                }
              }}
            >
              <option value="movies">movies</option>
              <option value="tv">tv</option>
              <option value="music">music</option>
            </select>
          </label>
          <button type="submit">Add library</button>
        </form>
        <ul className="library-list">
          {(librariesQuery.data ?? []).map((library) => (
            <li key={library.id}>
              <span>{library.name}</span>
              <span>{library.path}</span>
              <button
                type="button"
                onClick={() => scanLibraryMutation.mutate(library.id)}
              >
                Scan {library.name}
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section aria-label="Movies">
        <h2>Movies</h2>
        {moviesQuery.isPending ? <p>Loading movies…</p> : null}
        {moviesQuery.isError ? <p>Failed to load movies</p> : null}
        <ul className="movie-grid">
          {(moviesQuery.data ?? []).map((movie) => (
            <li key={movie.id}>
              {movie.posterUrl != null ? (
                <img src={joinStreamUrl(baseUrl, movie.posterUrl)} alt={movie.title} />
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

      <section aria-label="Music">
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

      <section aria-label="Player">
        <h2>Player</h2>
        {streamUrl == null ? (
          <p>No stream selected</p>
        ) : (
          <p>Playing: {streamUrl}</p>
        )}
      </section>
    </main>
  )
}

export default App

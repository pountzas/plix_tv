import { useMutation, useQuery } from '@tanstack/react-query'
import type { PlixClient } from '../api/types'
import { resolvePlayableUrl } from '../lib/playback'
import { EmbeddedVideoSurface } from '../player/EmbeddedVideoSurface'
import { usePlayerChromeStore } from '../stores/playerChromeStore'

type LibraryMusicPlayerProps = {
  client: PlixClient
  baseUrl: string
}

export function LibraryMusicPlayer({
  client,
  baseUrl,
}: LibraryMusicPlayerProps) {
  const streamUrl = usePlayerChromeStore((state) => state.streamUrl)
  const playbackStartMs = usePlayerChromeStore((state) => state.playbackStartMs)
  const setStreamUrl = usePlayerChromeStore((state) => state.setStreamUrl)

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
    },
  })

  return (
    <>
      <section className="app-view" aria-label="Music">
        <h2>Music</h2>
        <ul className="track-list">
          {(tracksQuery.data ?? []).map((track) => (
            <li key={track.id}>
              <span>{track.title}</span>
              <button
                type="button"
                disabled={playMutation.isPending}
                onClick={() => { playMutation.mutate(track.id); }}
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
            <EmbeddedVideoSurface
              streamUrl={streamUrl}
              startMs={playbackStartMs}
            />
            <p className="player-stream-label">Playing: {streamUrl}</p>
          </>
        )}
      </section>
    </>
  )
}
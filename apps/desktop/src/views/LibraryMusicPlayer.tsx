import { useMutation, useQuery } from '@tanstack/react-query'
import type { PlixClient } from '../api/types'
import type { PlayOptions } from '../lib/playback'
import { resolvePlayableUrl } from '../lib/playback'
import { usePlayerChromeStore } from '../stores/playerChromeStore'

type LibraryMusicPlayerProps = {
  client: PlixClient
  baseUrl: string
  onPlay?: (streamUrl: string, options?: PlayOptions) => void | Promise<void>
}

export function LibraryMusicPlayer({
  client,
  baseUrl,
  onPlay,
}: LibraryMusicPlayerProps) {
  const streamUrl = usePlayerChromeStore((state) => state.streamUrl)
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
    onSuccess: async (session) => {
      const absoluteUrl = resolvePlayableUrl(baseUrl, session)
      if (absoluteUrl == null) {
        setStreamUrl(null)
        return
      }
      setStreamUrl(absoluteUrl)
      await onPlay?.(absoluteUrl)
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
          <p>Playing: {streamUrl}</p>
        )}
      </section>
    </>
  )
}
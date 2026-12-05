import { useMutation, useQuery } from '@tanstack/react-query'
import type { PlixClient } from '../api/types'
import { resolvePlayableUrl } from '../lib/playback'
import { EmbeddedVideoSurface } from '../player/EmbeddedVideoSurface'
import { PlayerOverlay } from '../player/PlayerOverlay'
import { useMpvPlaybackState } from '../player/useMpvPlaybackState'
import { usePlayerProgressSave } from '../player/usePlayerProgressSave'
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
  const playbackContext = usePlayerChromeStore((state) => state.playbackContext)
  const setStreamUrl = usePlayerChromeStore((state) => state.setStreamUrl)

  const mpvPlayback = useMpvPlaybackState(streamUrl != null)
  const active = streamUrl != null && playbackContext != null

  usePlayerProgressSave({
    active,
    baseUrl,
    mediaId: playbackContext?.mediaId ?? null,
    positionMs: mpvPlayback.positionMs,
    durationMs: mpvPlayback.durationMs,
    paused: mpvPlayback.paused,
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
    onSuccess: (session, mediaId) => {
      const absoluteUrl = resolvePlayableUrl(baseUrl, session)
      if (absoluteUrl == null) {
        setStreamUrl(null)
        return
      }
      const trackTitle =
        tracksQuery.data?.find((track) => track.id === mediaId)?.title ?? mediaId
      setStreamUrl(absoluteUrl, {
        context: {
          mediaId,
          mediaKind: 'movie',
          title: trackTitle,
          playbackMode: session.mode,
        },
      })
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
        {streamUrl == null || playbackContext == null ? (
          <p>No stream selected</p>
        ) : (
          <div className="player-stage" data-player-stage>
            <EmbeddedVideoSurface
              streamUrl={streamUrl}
              startMs={playbackStartMs}
            />
            <PlayerOverlay
              baseUrl={baseUrl}
              context={playbackContext}
              playback={mpvPlayback}
              onStop={() => { setStreamUrl(null); }}
            />
          </div>
        )}
      </section>
    </>
  )
}
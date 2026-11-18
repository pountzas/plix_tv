import { useVideoPlayer, VideoView } from 'expo-video'
import { useEffect, useMemo, useState } from 'react'
import {
  ActivityIndicator,
  Button,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { createClient } from '../api/client'
import type { MediaKindDto } from '../api/types'
import {
  loadPairing,
  type KeyValueStore,
  type PairingState,
} from '../pairing/pairingStore'
import { createSecureStoreAdapter } from '../pairing/secureStoreAdapter'
import {
  PlaybackUnavailableError,
  startLocalPlayback,
} from '../player/createPlayback'
import { createExpoVideoPlayer } from '../player/ExpoVideoPlayer'
import { wireProgressOnPause } from '../player/progressOnPause'

type PlayerScreenProps = {
  mediaId: string
  mediaKind: MediaKindDto
  onBack: () => void
  onNeedPair: () => void
  store?: KeyValueStore
}

export function PlayerScreen({
  mediaId,
  mediaKind,
  onBack,
  onNeedPair,
  store,
}: PlayerScreenProps) {
  const [pairing, setPairing] = useState<PairingState | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)
  const [starting, setStarting] = useState(true)

  const videoPlayer = useVideoPlayer(null)
  const mediaPlayer = useMemo(
    () =>
      createExpoVideoPlayer(videoPlayer, {
        authToken: pairing?.token ?? null,
        certSha256: pairing?.certSha256 ?? null,
        baseUrl: pairing?.baseUrl ?? null,
      }),
    [pairing?.baseUrl, pairing?.certSha256, pairing?.token, videoPlayer],
  )

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const loaded = await loadPairing(store ?? createSecureStoreAdapter())
      if (cancelled) {
        return
      }
      if (loaded === null) {
        onNeedPair()
        return
      }
      setPairing(loaded)
    })()
    return () => {
      cancelled = true
    }
  }, [onNeedPair, store])

  useEffect(() => {
    if (pairing === undefined || pairing === null) {
      return
    }

    let cancelled = false
    const client = createClient({
      baseUrl: pairing.baseUrl,
      token: pairing.token,
      certSha256: pairing.certSha256,
    })
    const onPause = wireProgressOnPause({
      client,
      player: mediaPlayer,
      mediaId,
    })

    const subscription = videoPlayer.addListener(
      'playingChange',
      ({ isPlaying, oldIsPlaying }) => {
        if (oldIsPlaying === true && isPlaying === false) {
          void onPause()
        }
      },
    )

    let sessionId: string | null = null
    void (async () => {
      setStarting(true)
      setError(null)
      try {
        sessionId = await startLocalPlayback(
          client,
          mediaPlayer,
          mediaId,
          mediaKind,
          pairing.baseUrl,
        )
      } catch (err) {
        if (cancelled) {
          return
        }
        if (err instanceof PlaybackUnavailableError) {
          setError(err.message)
        } else {
          setError(err instanceof Error ? err.message : 'Playback failed')
        }
      } finally {
        if (!cancelled) {
          setStarting(false)
        }
      }
    })()

    return () => {
      cancelled = true
      subscription.remove()
      if (sessionId !== null && sessionId !== '') {
        void client.deletePlaybackSession(sessionId)
      }
    }
  }, [mediaId, mediaKind, mediaPlayer, pairing, videoPlayer])

  if (pairing === undefined) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator />
      </View>
    )
  }

  return (
    <View style={styles.container}>
      <Button title="Back" onPress={onBack} />
      {starting ? <ActivityIndicator style={styles.spinner} /> : null}
      {error !== null ? <Text style={styles.error}>{error}</Text> : null}
      <VideoView
        style={styles.video}
        player={videoPlayer}
        nativeControls
        contentFit="contain"
      />
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
    paddingTop: 16,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#000',
  },
  spinner: {
    marginVertical: 8,
  },
  error: {
    color: '#ff8a80',
    paddingHorizontal: 16,
    marginBottom: 8,
  },
  video: {
    flex: 1,
    width: '100%',
  },
})

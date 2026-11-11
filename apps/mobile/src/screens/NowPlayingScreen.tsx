import { useEffect, useState } from 'react'
import { ActivityIndicator, Button, StyleSheet, Text, View } from 'react-native'
import { createClient } from '../api/client'
import type { MediaKindDto, PlixClient } from '../api/types'
import { castSessionBody } from '../cast/castSessionBody'
import { pickTv } from '../cast/pickTv'
import {
  loadPairing,
  type KeyValueStore,
  type PairingState,
} from '../pairing/pairingStore'
import { createSecureStoreAdapter } from '../pairing/secureStoreAdapter'

const SEEK_STEP_MS = 15_000

type NowPlayingScreenProps = {
  mediaId: string
  mediaKind: MediaKindDto
  onBack: () => void
  onNeedPair: () => void
  store?: KeyValueStore
}

export function NowPlayingScreen({
  mediaId,
  mediaKind,
  onBack,
  onNeedPair,
  store,
}: NowPlayingScreenProps) {
  const [pairing, setPairing] = useState<PairingState | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)
  const [tvName, setTvName] = useState<string | null>(null)
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [positionMs, setPositionMs] = useState(0)
  const [busy, setBusy] = useState(false)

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
    let startedId: string | null = null
    const client = createClient({
      baseUrl: pairing.baseUrl,
      token: pairing.token,
    })
    void (async () => {
      try {
        const started = await startCast(client, mediaId, mediaKind)
        if (cancelled) {
          return
        }
        setTvName(started.tvName)
        startedId = started.sessionId
        setSessionId(started.sessionId)
        setError(null)
      } catch (err) {
        if (cancelled) {
          return
        }
        setError(err instanceof Error ? err.message : 'Cast failed')
      }
    })()
    return () => {
      cancelled = true
      if (startedId !== null && startedId !== '') {
        void client.deletePlaybackSession(startedId)
      }
    }
  }, [mediaId, mediaKind, pairing])

  async function send(command: Parameters<PlixClient['sendPlaybackCommand']>[1]) {
    if (pairing === undefined || pairing === null || sessionId === null) {
      return
    }
    setBusy(true)
    setError(null)
    try {
      const client = createClient({
        baseUrl: pairing.baseUrl,
        token: pairing.token,
      })
      await client.sendPlaybackCommand(sessionId, command)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Command failed')
    } finally {
      setBusy(false)
    }
  }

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
      <Text style={styles.title}>Now playing</Text>
      <Text style={styles.meta}>{tvName ?? 'Looking for a TV…'}</Text>
      {sessionId === null && error === null ? <ActivityIndicator /> : null}
      {error !== null ? <Text style={styles.error}>{error}</Text> : null}
      <View style={styles.controls}>
        <Button
          title="Pause"
          disabled={sessionId === null || busy}
          onPress={() => {
            void send({ type: 'Pause' })
          }}
        />
        <Button
          title="Seek"
          disabled={sessionId === null || busy}
          onPress={() => {
            const next = positionMs + SEEK_STEP_MS
            setPositionMs(next)
            void send({ type: 'Seek', positionMs: next })
          }}
        />
      </View>
    </View>
  )
}

async function startCast(
  client: PlixClient,
  mediaId: string,
  mediaKind: MediaKindDto,
): Promise<{ tvName: string; sessionId: string }> {
  const tv = pickTv(await client.listDevices())
  if (tv === undefined) {
    throw new Error('No paired TV')
  }
  const session = await client.createPlaybackSession(
    castSessionBody(mediaId, mediaKind, tv.id),
  )
  if (session.sessionId === undefined || session.sessionId === null || session.sessionId === '') {
    throw new Error('Server did not return sessionId')
  }
  return { tvName: tv.name, sessionId: session.sessionId }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
    padding: 16,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  title: {
    fontSize: 22,
    fontWeight: '600',
    marginTop: 16,
  },
  meta: {
    marginTop: 8,
    marginBottom: 16,
    color: '#333',
  },
  error: {
    color: '#b00020',
    marginBottom: 12,
  },
  controls: {
    gap: 12,
  },
})

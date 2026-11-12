import { useEffect, useRef, useState } from 'react'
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
import {
  performNowPlayingAction,
  type LastSeek,
  type NowPlayingAction,
} from './nowPlayingCommands'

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
  const [busy, setBusy] = useState(false)
  const lastSeek = useRef<LastSeek | null>(null)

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

  async function run(action: NowPlayingAction) {
    if (pairing === undefined || pairing === null || sessionId === null) {
      return
    }
    setBusy(true)
    setError(null)
    let leave = false
    try {
      const client = createClient({
        baseUrl: pairing.baseUrl,
        token: pairing.token,
      })
      const result = await performNowPlayingAction({
        action,
        client,
        sessionId,
        lastSeek: lastSeek.current,
      })
      if (result.seek) {
        lastSeek.current = result.seek
      }
      leave = result.leave
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Command failed')
    } finally {
      setBusy(false)
    }
    if (leave) {
      onBack()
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
            void run('pause')
          }}
        />
        <Button
          title="Resume"
          disabled={sessionId === null || busy}
          onPress={() => {
            void run('resume')
          }}
        />
        <Button
          title="Stop"
          disabled={sessionId === null || busy}
          onPress={() => {
            void run('stop')
          }}
        />
        <Button
          title="Seek +15s"
          disabled={sessionId === null || busy}
          onPress={() => {
            void run('seek')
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
    castSessionBody(mediaId, mediaKind, tv.id, tv.capabilities),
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

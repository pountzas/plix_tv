import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Button, StyleSheet, Text, View } from 'react-native'
import { createClient } from '../api/client'
import type { DeviceDto, MediaKindDto } from '../api/types'
import { prepareCast, switchCast, type PreparedCast } from '../cast/startCast'
import {
  loadPairing,
  loadSelectedTv,
  type KeyValueStore,
  type StoredPairing,
} from '../pairing/pairingStore'
import { createSecureStoreAdapter } from '../pairing/secureStoreAdapter'
import { createEffectAliveToken } from '../lib/effectAlive'
import { colors } from '../theme/tokens'
import {
  performNowPlayingAction,
  type LastSeek,
  type NowPlayingAction,
} from './nowPlayingCommands'

type NowPlayingScreenProps = {
  mediaId: string
  mediaKind: MediaKindDto
  initialCastSession?: { sessionId: string; tvName: string }
  onBack: () => void
  onNeedPair: () => void
  store?: KeyValueStore
}

export function NowPlayingScreen({
  mediaId,
  mediaKind,
  initialCastSession,
  onBack,
  onNeedPair,
  store,
}: NowPlayingScreenProps) {
  const [pairing, setPairing] = useState<StoredPairing | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)
  const [tvName, setTvName] = useState<string | null>(
    () => initialCastSession?.tvName ?? null,
  )
  const [sessionId, setSessionId] = useState<string | null>(
    () => initialCastSession?.sessionId ?? null,
  )
  const [busy, setBusy] = useState(false)
  const [choices, setChoices] = useState<DeviceDto[] | null>(null)
  const [pairedTvs, setPairedTvs] = useState<DeviceDto[]>([])
  const lastSeek = useRef<LastSeek | null>(null)
  const sessionRef = useRef<string | null>(null)
  const currentTvRef = useRef<string | null>(null)
  const castGeneration = useRef(0)

  const pairingLoadAliveRef = useRef(true)
  useEffect(() => {
    pairingLoadAliveRef.current = true
    void (async () => {
      const loaded = await loadPairing(store ?? createSecureStoreAdapter())
      if (!pairingLoadAliveRef.current) {
        return
      }
      if (loaded === null) {
        onNeedPair()
        return
      }
      setPairing(loaded)
    })()
    return () => {
      pairingLoadAliveRef.current = false
    }
  }, [onNeedPair, store])

  function applyPrepared(prepared: PreparedCast) {
    switch (prepared.type) {
      case 'started':
        sessionRef.current = prepared.sessionId
        currentTvRef.current = prepared.tvId
        setSessionId(prepared.sessionId)
        setTvName(prepared.tvName)
        setPairedTvs(prepared.tvs)
        setChoices(null)
        setError(null)
        break
      case 'choose':
        currentTvRef.current = null
        setPairedTvs(prepared.tvs)
        setChoices(prepared.tvs)
        setTvName(null)
        setSessionId(null)
        break
      case 'none':
        currentTvRef.current = null
        setPairedTvs([])
        setChoices(null)
        setError('No paired TV')
        break
      default: {
        const unreachable: never = prepared
        return unreachable
      }
    }
  }

  useEffect(() => {
    if (initialCastSession !== undefined) {
      sessionRef.current = initialCastSession.sessionId
      return () => {
        if (pairing === undefined) {
          return
        }
        const client = createClient({
          baseUrl: pairing.baseUrl,
          token: pairing.token,
          certSha256: pairing.certSha256,
        })
        void client
          .deletePlaybackSession(initialCastSession.sessionId)
          .catch(() => undefined)
      }
    }
    if (pairing === undefined) {
      return
    }
    const generation = ++castGeneration.current
    const alive = createEffectAliveToken()
    const client = createClient({
      baseUrl: pairing.baseUrl,
      token: pairing.token,
      certSha256: pairing.certSha256,
    })
    const kv = store ?? createSecureStoreAdapter()
    void (async () => {
      setChoices(null)
      setError(null)
      setTvName(null)
      setSessionId(null)
      try {
        const selectedId = await loadSelectedTv(kv)
        if (!alive.isAlive()) {
          return
        }
        const prepared = await prepareCast({
          client,
          mediaId,
          mediaKind,
          selectedId,
        })
        if (!alive.isAlive() || generation !== castGeneration.current) {
          releasePreparedSession(client, prepared)
          return
        }
        applyPrepared(prepared)
      } catch (err) {
        if (!alive.isAlive() || generation !== castGeneration.current) {
          return
        }
        setError(err instanceof Error ? err.message : 'Cast failed')
      }
    })()
    return () => {
      alive.dispose()
      castGeneration.current += 1
      const id = sessionRef.current
      sessionRef.current = null
      currentTvRef.current = null
      if (id !== null && id !== '') {
        void client.deletePlaybackSession(id).catch(() => undefined)
      }
    }
  }, [initialCastSession, mediaId, mediaKind, pairing, store])

  async function chooseTv(tvId: string) {
    if (pairing === undefined) {
      return
    }
    const generation = castGeneration.current
    setBusy(true)
    setError(null)
    const client = createClient({
      baseUrl: pairing.baseUrl,
      token: pairing.token,
      certSha256: pairing.certSha256,
    })
    const sessionIdNow = sessionRef.current
    const tvIdNow = currentTvRef.current
    try {
      const switched = await switchCast({
        client,
        store: store ?? createSecureStoreAdapter(),
        mediaId,
        mediaKind,
        tvId,
        current:
          sessionIdNow !== null && sessionIdNow !== '' && tvIdNow !== null
            ? { tvId: tvIdNow, sessionId: sessionIdNow }
            : null,
      })
      if (generation !== castGeneration.current) {
        if (switched !== 'unchanged') {
          void client.deletePlaybackSession(switched.sessionId).catch(() => undefined)
        }
        return
      }
      if (switched === 'unchanged') {
        setChoices(null)
        return
      }
      sessionRef.current = switched.sessionId
      currentTvRef.current = switched.tvId
      setSessionId(switched.sessionId)
      setTvName(switched.tvName)
      setChoices(null)
      setError(null)
    } catch (err) {
      if (generation !== castGeneration.current) {
        return
      }
      setError(err instanceof Error ? err.message : 'Cast failed')
    } finally {
      if (generation === castGeneration.current) {
        setBusy(false)
      }
    }
  }

  async function run(action: NowPlayingAction) {
    if (pairing === undefined || sessionId === null) {
      return
    }
    setBusy(true)
    setError(null)
    let leave = false
    try {
      const client = createClient({
        baseUrl: pairing.baseUrl,
        token: pairing.token,
        certSha256: pairing.certSha256,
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

  const showChangeTv = pairedTvs.length > 1 && sessionId !== null && choices === null

  return (
    <View style={styles.container}>
      <Button title="Back" onPress={onBack} />
      <Text style={styles.title}>Now playing</Text>
      <Text style={styles.meta}>
        {choices !== null ? 'Choose a TV' : (tvName ?? 'Looking for a TV…')}
      </Text>
      {choices === null && sessionId === null && error === null ? (
        <ActivityIndicator />
      ) : null}
      {error !== null ? <Text style={styles.error}>{error}</Text> : null}
      {choices !== null ? (
        <TvPicker
          tvs={choices}
          disabled={busy}
          onSelect={(tvId) => {
            void chooseTv(tvId)
          }}
          onKeep={sessionId !== null ? () => { setChoices(null); } : undefined}
        />
      ) : (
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
          {showChangeTv ? (
            <Button
              title="Change TV"
              disabled={busy}
              onPress={() => {
                setChoices(pairedTvs)
              }}
            />
          ) : null}
        </View>
      )}
    </View>
  )
}

function TvPicker({
  tvs,
  disabled,
  onSelect,
  onKeep,
}: {
  tvs: DeviceDto[]
  disabled: boolean
  onSelect: (tvId: string) => void
  onKeep?: () => void
}) {
  return (
    <View style={styles.controls}>
      {tvs.map((tv) => (
        <Button
          key={tv.id}
          title={tv.name}
          disabled={disabled}
          onPress={() => {
            onSelect(tv.id)
          }}
        />
      ))}
      {onKeep !== undefined ? (
        <Button title="Keep this TV" disabled={disabled} onPress={onKeep} />
      ) : null}
    </View>
  )
}

function releasePreparedSession(
  client: { deletePlaybackSession: (sessionId: string) => Promise<void> },
  prepared: PreparedCast,
) {
  if (prepared.type !== 'started' || prepared.sessionId === '') {
    return
  }
  void client.deletePlaybackSession(prepared.sessionId)
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
    padding: 16,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },
  title: {
    fontSize: 22,
    fontWeight: '600',
    marginTop: 16,
    color: colors.text,
  },
  meta: {
    marginTop: 8,
    marginBottom: 16,
    color: colors.textMuted,
  },
  error: {
    color: colors.danger,
    marginBottom: 12,
  },
  controls: {
    gap: 12,
  },
})

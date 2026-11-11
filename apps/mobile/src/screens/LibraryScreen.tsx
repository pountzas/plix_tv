import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Button,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { createClient } from '../api/client'
import type { MovieDto } from '../api/types'
import { pickTv } from '../cast/pickTv'
import {
  loadPairing,
  type KeyValueStore,
  type PairingState,
} from '../pairing/pairingStore'
import { createSecureStoreAdapter } from '../pairing/secureStoreAdapter'

type LibraryScreenProps = {
  onNeedPair: () => void
  onPlayMovie: (mediaId: string) => void
  onPlayOnTv: (mediaId: string) => void
  store?: KeyValueStore
}

export function LibraryScreen({
  onNeedPair,
  onPlayMovie,
  onPlayOnTv,
  store,
}: LibraryScreenProps) {
  const [pairing, setPairing] = useState<PairingState | undefined>(undefined)
  const [selectedMovieId, setSelectedMovieId] = useState<string | null>(null)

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

  const moviesQuery = useQuery({
    queryKey: ['movies', pairing?.baseUrl, pairing?.token],
    enabled: pairing !== undefined && pairing !== null,
    queryFn: async (): Promise<MovieDto[]> => {
      if (pairing === undefined || pairing === null) {
        return []
      }
      const client = createClient({
        baseUrl: pairing.baseUrl,
        token: pairing.token,
      })
      return client.listMovies()
    },
  })

  const devicesQuery = useQuery({
    queryKey: ['devices', pairing?.baseUrl, pairing?.token],
    enabled: pairing !== undefined && pairing !== null,
    queryFn: async () => {
      if (pairing === undefined || pairing === null) {
        return []
      }
      const client = createClient({
        baseUrl: pairing.baseUrl,
        token: pairing.token,
      })
      return client.listDevices()
    },
  })

  const tv = pickTv(devicesQuery.data ?? [])

  if (pairing === undefined) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator />
      </View>
    )
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Library</Text>
      <Button
        title={tv === undefined ? 'Play on TV' : `Play on TV (${tv.name})`}
        disabled={tv === undefined || selectedMovieId === null}
        onPress={() => {
          if (selectedMovieId !== null) {
            onPlayOnTv(selectedMovieId)
          }
        }}
      />
      {selectedMovieId === null ? (
        <Text style={styles.hint}>Select a movie, then Play on TV. Tap Play for this phone.</Text>
      ) : null}
      {moviesQuery.isPending ? <ActivityIndicator /> : null}
      {moviesQuery.isError ? (
        <Text style={styles.error}>
          {moviesQuery.error instanceof Error
            ? moviesQuery.error.message
            : 'Failed to load movies'}
        </Text>
      ) : null}
      <FlatList
        data={moviesQuery.data ?? []}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <Pressable
            style={[
              styles.row,
              item.id === selectedMovieId ? styles.rowSelected : null,
            ]}
            onPress={() => setSelectedMovieId(item.id)}
            accessibilityRole="button"
          >
            <Text style={styles.rowTitle}>
              {item.title}
              {item.year !== null ? ` (${item.year})` : ''}
            </Text>
            <Button title="Play" onPress={() => onPlayMovie(item.id)} />
          </Pressable>
        )}
        ListEmptyComponent={
          moviesQuery.isPending ? null : (
            <Text style={styles.empty}>No movies yet</Text>
          )
        }
      />
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
    backgroundColor: '#fff',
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
    marginBottom: 12,
  },
  row: {
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#ddd',
  },
  rowSelected: {
    backgroundColor: '#f3f3f3',
  },
  rowTitle: {
    fontSize: 16,
    marginBottom: 8,
  },
  hint: {
    color: '#666',
    marginBottom: 8,
  },
  empty: {
    marginTop: 24,
    color: '#666',
  },
  error: {
    color: '#b00020',
    marginBottom: 8,
  },
})

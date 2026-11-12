import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Button,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { createClient } from '../api/client'
import type { DeviceDto, MovieDto, TrackDto } from '../api/types'
import { moviePosterSource, musicSection } from './libraryRows'
import { pickTv } from '../cast/pickTv'
import {
  loadPairing,
  loadSelectedTv,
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
  const [selectedTvId, setSelectedTvId] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const kv = store ?? createSecureStoreAdapter()
      const loaded = await loadPairing(kv)
      if (cancelled) {
        return
      }
      if (loaded === null) {
        onNeedPair()
        return
      }
      const selected = await loadSelectedTv(kv)
      if (cancelled) {
        return
      }
      setSelectedTvId(selected)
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

  const tracksQuery = useQuery({
    queryKey: ['tracks', pairing?.baseUrl, pairing?.token],
    enabled: pairing !== undefined && pairing !== null,
    queryFn: async (): Promise<TrackDto[]> => {
      if (pairing === undefined || pairing === null) {
        return []
      }
      const client = createClient({
        baseUrl: pairing.baseUrl,
        token: pairing.token,
      })
      return client.listTracks()
    },
  })

  const music = musicSection(tracksQuery.data ?? [])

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

  const devices = devicesQuery.data ?? []
  const tv = pickTv(devices, selectedTvId ?? undefined)
  const castTitle = castButtonTitle(tv, devices)
  const castEnabled = tv !== undefined || devices.some((device) => device.kind === 'tv')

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
        title={castTitle}
        disabled={!castEnabled || selectedMovieId === null}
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
          pairing === undefined ? null : (
          <MovieRow
            movie={item}
            pairing={pairing}
            selected={item.id === selectedMovieId}
            onSelect={() => setSelectedMovieId(item.id)}
            onPlay={() => onPlayMovie(item.id)}
          />
          )
        )}
        ListEmptyComponent={
          moviesQuery.isPending ? null : (
            <Text style={styles.empty}>No movies yet</Text>
          )
        }
      />
      {music === null ? null : (
        <View>
          <Text style={styles.title}>{music.heading}</Text>
          {music.titles.map((title, index) => (
            <View key={music.playIds[index]} style={styles.row}>
              <Text style={styles.rowTitle}>{title}</Text>
              <Button
                title="Play"
                onPress={() => onPlayMovie(music.playIds[index] ?? '')}
              />
            </View>
          ))}
        </View>
      )}
    </View>
  )
}

function castButtonTitle(
  tv: DeviceDto | undefined,
  devices: DeviceDto[],
): string {
  if (tv !== undefined) {
    return `Play on TV (${tv.name})`
  }
  if (devices.some((device) => device.kind === 'tv')) {
    return 'Choose a TV'
  }
  return 'Play on TV'
}

function MovieRow({
  movie,
  pairing,
  selected,
  onSelect,
  onPlay,
}: {
  movie: MovieDto
  pairing: { baseUrl: string; token: string }
  selected: boolean
  onSelect: () => void
  onPlay: () => void
}) {
  const poster = moviePosterSource(movie, pairing)
  return (
    <Pressable
      style={[styles.row, selected ? styles.rowSelected : null]}
      onPress={onSelect}
      accessibilityRole="button"
    >
      {poster === null ? null : (
        <Image source={poster} style={styles.poster} accessibilityLabel={movie.title} />
      )}
      <Text style={styles.rowTitle}>
        {movie.title}
        {movie.year !== null ? ` (${movie.year})` : ''}
      </Text>
      <Button title="Play" onPress={onPlay} />
    </Pressable>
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
  poster: {
    width: 72,
    height: 108,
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

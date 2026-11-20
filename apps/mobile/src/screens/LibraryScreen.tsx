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
import { StateView } from '../components/StateView'
import { createClient } from '../api/client'
import type {
  DeviceDto,
  EpisodeDto,
  MediaKindDto,
  MovieDto,
  ShowDto,
  TrackDto,
} from '../api/types'
import { moviePosterSource, musicSection, showsSection } from './libraryRows'
import { ShowsSection } from './ShowsSection'
import { pickTv } from '../cast/pickTv'
import {
  loadPairing,
  loadSelectedTv,
  type KeyValueStore,
  type PairingState,
} from '../pairing/pairingStore'
import { createSecureStoreAdapter } from '../pairing/secureStoreAdapter'
import { colors } from '../theme/tokens'
import {
  isLikelyNetworkError,
  libraryEmptyCopy,
  libraryLoadingCopy,
  libraryOfflineCopy,
} from './libraryState'

type SelectedMedia = {
  mediaId: string
  mediaKind: MediaKindDto
}

type LibraryScreenProps = {
  onNeedPair: () => void
  onPlay: (mediaId: string, mediaKind: MediaKindDto, title: string) => void
  onPlayOnTv: (mediaId: string, mediaKind: MediaKindDto) => void
  initialOpenShowId?: string
  store?: KeyValueStore
}

export function LibraryScreen({
  onNeedPair,
  onPlay,
  onPlayOnTv,
  initialOpenShowId,
  store,
}: LibraryScreenProps) {
  const [pairing, setPairing] = useState<PairingState | undefined>(undefined)
  const [selected, setSelected] = useState<SelectedMedia | null>(null)
  const [openShowId, setOpenShowId] = useState<string | null>(
    () => initialOpenShowId ?? null,
  )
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
      const storedTvId = await loadSelectedTv(kv)
      if (cancelled) {
        return
      }
      setSelectedTvId(storedTvId)
      setPairing(loaded)
    })()
    return () => {
      cancelled = true
    }
  }, [onNeedPair, store])

  const client =
    pairing !== undefined && pairing !== null
      ? createClient({
          baseUrl: pairing.baseUrl,
          token: pairing.token,
          certSha256: pairing.certSha256,
        })
      : null

  const serverInfoQuery = useQuery({
    queryKey: ['serverInfo', pairing?.baseUrl, pairing?.token],
    enabled: client !== null,
    queryFn: () => client!.getServerInfo(),
  })

  const serverName = serverInfoQuery.data?.name ?? 'your PC'

  const moviesQuery = useQuery({
    queryKey: ['movies', pairing?.baseUrl, pairing?.token],
    enabled: client !== null,
    queryFn: async (): Promise<MovieDto[]> => {
      if (client === null) {
        return []
      }
      return client.listMovies()
    },
  })

  const showsQuery = useQuery({
    queryKey: ['shows', pairing?.baseUrl, pairing?.token],
    enabled: pairing !== undefined && pairing !== null,
    queryFn: async (): Promise<ShowDto[]> => {
      if (pairing === undefined || pairing === null) {
        return []
      }
      const client = createClient({
        baseUrl: pairing.baseUrl,
        token: pairing.token,
        certSha256: pairing.certSha256,
      })
      return client.listShows()
    },
  })

  const episodesQuery = useQuery({
    queryKey: ['show-episodes', pairing?.baseUrl, pairing?.token, openShowId],
    enabled: pairing !== undefined && pairing !== null && openShowId !== null,
    queryFn: async (): Promise<EpisodeDto[]> => {
      if (pairing === undefined || pairing === null || openShowId === null) {
        return []
      }
      const client = createClient({
        baseUrl: pairing.baseUrl,
        token: pairing.token,
        certSha256: pairing.certSha256,
      })
      return client.listShowEpisodes(openShowId)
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
        certSha256: pairing.certSha256,
      })
      return client.listTracks()
    },
  })

  const music = musicSection(tracksQuery.data ?? [])
  const shows = showsSection(showsQuery.data ?? [])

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
        certSha256: pairing.certSha256,
      })
      return client.listDevices()
    },
  })

  const devices = devicesQuery.data ?? []
  const tv = pickTv(devices, selectedTvId ?? undefined)
  const castTitle = castButtonTitle(tv, devices)
  const castEnabled = tv !== undefined || devices.some((device) => device.kind === 'tv')

  if (pairing === undefined || pairing === null) {
    return (
      <View style={styles.centered}>
        <StateView
          icon={<ActivityIndicator color={colors.accent} />}
          body={libraryLoadingCopy()}
        />
      </View>
    )
  }

  const moviesOffline =
    moviesQuery.isError && isLikelyNetworkError(moviesQuery.error)
  const moviesLoading = moviesQuery.isPending && moviesQuery.data === undefined
  const emptyCopy = libraryEmptyCopy()
  const offlineCopy = libraryOfflineCopy(serverName)

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Library</Text>
      <Button
        title={castTitle}
        disabled={!castEnabled || selected === null}
        onPress={() => {
          if (selected !== null) {
            onPlayOnTv(selected.mediaId, selected.mediaKind)
          }
        }}
      />
      {selected === null ? (
        <Text style={styles.hint}>
          Select a movie or episode, then Play on TV. Tap Play for this phone.
        </Text>
      ) : null}
      {moviesLoading ? (
        <StateView
          icon={<ActivityIndicator color={colors.accent} />}
          body={libraryLoadingCopy()}
        />
      ) : null}
      {moviesOffline ? (
        <StateView
          title={offlineCopy.title}
          body={offlineCopy.body}
          action={{
            label: offlineCopy.actionLabel,
            onPress: () => {
              void moviesQuery.refetch()
            },
          }}
        />
      ) : null}
      {!moviesLoading && !moviesOffline && moviesQuery.isError ? (
        <StateView
          title="Couldn't load movies"
          body={
            moviesQuery.error instanceof Error
              ? moviesQuery.error.message
              : 'Failed to load movies'
          }
          action={{
            label: 'Retry',
            onPress: () => {
              void moviesQuery.refetch()
            },
          }}
        />
      ) : null}
      <FlatList
        style={styles.list}
        data={moviesOffline || moviesLoading ? [] : (moviesQuery.data ?? [])}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <MovieRow
            movie={item}
            pairing={pairing}
            selected={selected?.mediaId === item.id && selected.mediaKind === 'movie'}
            onSelect={() => setSelected({ mediaId: item.id, mediaKind: 'movie' })}
            onPlay={() => onPlay(item.id, 'movie', item.title)}
          />
        )}
        ListEmptyComponent={
          moviesQuery.isPending || moviesOffline || moviesLoading ? null : (
            <StateView title={emptyCopy.title} body={emptyCopy.body} />
          )
        }
        ListFooterComponent={
          <View>
            {showsQuery.isPending ? <ActivityIndicator /> : null}
            {showsQuery.isError ? (
              <Text style={styles.error}>
                {showsQuery.error instanceof Error
                  ? showsQuery.error.message
                  : 'Failed to load shows'}
              </Text>
            ) : null}
            {shows === null ? null : (
              <ShowsSection
                heading={shows.heading}
                shows={shows.shows}
                pairing={pairing}
                openShowId={openShowId}
                episodes={episodesQuery.data ?? []}
                episodesPending={episodesQuery.isLoading}
                episodesError={
                  episodesQuery.isError
                    ? episodesQuery.error instanceof Error
                      ? episodesQuery.error.message
                      : 'Failed to load episodes'
                    : null
                }
                selectedEpisodeId={selected?.mediaKind === 'episode' ? selected.mediaId : null}
                onOpenShow={(showId) => {
                  setOpenShowId((current) => (current === showId ? null : showId))
                  setSelected((current) => (current?.mediaKind === 'episode' ? null : current))
                }}
                onSelectEpisode={(episodeId) =>
                  setSelected({ mediaId: episodeId, mediaKind: 'episode' })
                }
                onPlayEpisode={(episodeId, episodeTitle) =>
                  onPlay(episodeId, 'episode', episodeTitle)
                }
              />
            )}
            {music === null ? null : (
              <View>
                <Text style={styles.title}>{music.heading}</Text>
                {music.titles.map((title, index) => (
                  <View key={music.playIds[index]} style={styles.row}>
                    <Text style={styles.rowTitle}>{title}</Text>
                    <Button
                      title="Play"
                      onPress={() =>
                        onPlay(music.playIds[index] ?? '', 'movie', title)
                      }
                    />
                  </View>
                ))}
              </View>
            )}
          </View>
        }
      />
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
    backgroundColor: colors.bg,
  },
  list: {
    flex: 1,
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
    marginBottom: 12,
    color: colors.text,
  },
  row: {
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowSelected: {
    backgroundColor: colors.surfaceRaised,
  },
  rowTitle: {
    fontSize: 16,
    marginBottom: 8,
    color: colors.text,
  },
  poster: {
    width: 72,
    height: 108,
    marginBottom: 8,
  },
  hint: {
    color: colors.textMuted,
    marginBottom: 8,
  },
  empty: {
    marginTop: 24,
    color: colors.textMuted,
  },
  error: {
    color: colors.danger,
    marginBottom: 8,
  },
})

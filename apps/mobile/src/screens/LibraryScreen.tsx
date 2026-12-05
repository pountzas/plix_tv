import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Button,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { StateView } from '../components/StateView'
import { createClient } from '../api/client'
import type { EpisodeDto, MediaKindDto, MovieDto, ShowDto, TrackDto } from '../api/types'
import { ContinueWatchingRow } from './ContinueWatchingRow'
import { MoviesGrid } from './MoviesGrid'
import { ShowsGrid } from './ShowsGrid'
import { ShowsSection } from './ShowsSection'
import {
  type LibraryTab,
  libraryScreenInitialOpenShowId,
  libraryScreenInitialTab,
  moviesGridHeading,
  musicSection,
  showsGridHeading,
  sortMoviesAz,
  sortShowsAz,
} from './libraryRows'
import {
  isLikelyNetworkError,
  libraryEmptyCopy,
  libraryLoadingCopy,
  libraryOfflineCopy,
} from './libraryState'
import {
  loadPairing,
  type KeyValueStore,
  type StoredPairing,
} from '../pairing/pairingStore'
import { createSecureStoreAdapter } from '../pairing/secureStoreAdapter'
import { colors, fonts, radius, spacing, typography } from '../theme/tokens'

type LibraryScreenProps = {
  onNeedPair: () => void
  onPlay: (mediaId: string, mediaKind: MediaKindDto, title: string) => void
  onPlayOnTv: (mediaId: string, mediaKind: MediaKindDto) => void
  onOpenMovie: (movieId: string, title: string) => void
  initialOpenShowId?: string
  store?: KeyValueStore
}

export function LibraryScreen({
  onNeedPair,
  onPlay,
  onPlayOnTv,
  onOpenMovie,
  initialOpenShowId,
  store,
}: LibraryScreenProps) {
  const [pairing, setPairing] = useState<StoredPairing | undefined>(undefined)
  const [tab, setTab] = useState<LibraryTab>(() =>
    libraryScreenInitialTab(initialOpenShowId),
  )
  const [openShowId, setOpenShowId] = useState<string | null>(() =>
    libraryScreenInitialOpenShowId(initialOpenShowId),
  )
  const [selectedEpisodeId, setSelectedEpisodeId] = useState<string | null>(null)

  const pairingLoadAliveRef = useRef(true)
  useEffect(() => {
    pairingLoadAliveRef.current = true
    void (async () => {
      const kv = store ?? createSecureStoreAdapter()
      const loaded = await loadPairing(kv)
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

  const clientOpts = useMemo(() => {
    if (pairing === undefined) {
      return null
    }
    return {
      baseUrl: pairing.baseUrl,
      token: pairing.token,
      certSha256: pairing.certSha256,
    }
  }, [pairing])

  const moviesQuery = useQuery({
    queryKey: ['movies', clientOpts?.baseUrl, clientOpts?.token],
    enabled: clientOpts !== null,
    queryFn: async (): Promise<MovieDto[]> => {
      if (clientOpts === null) {
        return []
      }
      return createClient(clientOpts).listMovies()
    },
  })

  const showsQuery = useQuery({
    queryKey: ['shows', clientOpts?.baseUrl, clientOpts?.token],
    enabled: clientOpts !== null,
    queryFn: async (): Promise<ShowDto[]> => {
      if (clientOpts === null) {
        return []
      }
      return createClient(clientOpts).listShows()
    },
  })

  const episodesQuery = useQuery({
    queryKey: ['show-episodes', clientOpts?.baseUrl, clientOpts?.token, openShowId],
    enabled: clientOpts !== null && openShowId !== null,
    queryFn: async (): Promise<EpisodeDto[]> => {
      if (clientOpts === null || openShowId === null) {
        return []
      }
      return createClient(clientOpts).listShowEpisodes(openShowId)
    },
  })

  const tracksQuery = useQuery({
    queryKey: ['tracks', clientOpts?.baseUrl, clientOpts?.token],
    enabled: clientOpts !== null,
    queryFn: async (): Promise<TrackDto[]> => {
      if (clientOpts === null) {
        return []
      }
      return createClient(clientOpts).listTracks()
    },
  })

  const continueQuery = useQuery({
    queryKey: ['continue-watching', clientOpts?.baseUrl, clientOpts?.token],
    enabled: clientOpts !== null,
    queryFn: async () => {
      if (clientOpts === null) {
        return []
      }
      return createClient(clientOpts).getContinueWatching()
    },
  })

  const serverQuery = useQuery({
    queryKey: ['server-info', clientOpts?.baseUrl, clientOpts?.token],
    enabled: clientOpts !== null,
    queryFn: async () => {
      if (clientOpts === null) {
        throw new Error('missing pairing')
      }
      return createClient(clientOpts).getServerInfo()
    },
  })

  const sortedMovies = useMemo(
    () => sortMoviesAz(moviesQuery.data ?? []),
    [moviesQuery.data],
  )
  const sortedShows = useMemo(
    () => sortShowsAz(showsQuery.data ?? []),
    [showsQuery.data],
  )
  const music = musicSection(tracksQuery.data ?? [])
  const continueItems = continueQuery.data ?? []

  const catalogLoading =
    tab === 'movies' ? moviesQuery.isLoading : showsQuery.isLoading
  const catalogOffline =
    tab === 'movies'
      ? moviesQuery.isError && isLikelyNetworkError(moviesQuery.error)
      : showsQuery.isError && isLikelyNetworkError(showsQuery.error)
  const catalogFetchError =
    tab === 'movies'
      ? moviesQuery.isError && !catalogOffline
        ? moviesQuery.error instanceof Error
          ? moviesQuery.error.message
          : 'Failed to load movies'
        : null
      : showsQuery.isError && !catalogOffline
        ? showsQuery.error instanceof Error
          ? showsQuery.error.message
          : 'Failed to load TV shows'
        : null

  const emptyCopy = libraryEmptyCopy()
  const offlineCopy = libraryOfflineCopy(serverQuery.data?.name ?? 'your PC')

  const retryCatalog = () => {
    void moviesQuery.refetch()
    void showsQuery.refetch()
    void serverQuery.refetch()
  }

  if (pairing === undefined) {
    return (
      <View style={styles.centered}>
        <StateView
          icon={<ActivityIndicator color={colors.accent} />}
          body={libraryLoadingCopy()}
        />
      </View>
    )
  }

  const serverName = serverQuery.data?.name ?? 'Library server'

  const handleOpenShowFromGrid = (showId: string) => {
    setOpenShowId(showId)
    setSelectedEpisodeId(null)
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.screenTitle}>Library</Text>
      <Text style={styles.serverName}>{serverName}</Text>

      <View style={styles.tabRow}>
        <LibraryTabButton
          label="Movies"
          active={tab === 'movies'}
          onPress={() => { setTab('movies'); }}
        />
        <LibraryTabButton
          label="TV Shows"
          active={tab === 'shows'}
          onPress={() => { setTab('shows'); }}
        />
      </View>

      {continueQuery.isPending ? null : (
        <ContinueWatchingRow
          items={continueItems}
          pairing={pairing}
          onResume={onPlay}
          onPlayOnTv={onPlayOnTv}
        />
      )}

      {catalogLoading ? (
        <StateView
          icon={<ActivityIndicator color={colors.accent} />}
          body={libraryLoadingCopy()}
        />
      ) : null}

      {catalogOffline ? (
        <StateView
          title={offlineCopy.title}
          body={offlineCopy.body}
          action={{
            label: offlineCopy.actionLabel,
            onPress: retryCatalog,
          }}
        />
      ) : null}

      {!catalogLoading && !catalogOffline && catalogFetchError !== null ? (
        <StateView
          title={tab === 'movies' ? "Couldn't load movies" : "Couldn't load TV shows"}
          body={catalogFetchError}
          action={{
            label: 'Retry',
            onPress: retryCatalog,
          }}
        />
      ) : null}

      {!catalogLoading && !catalogOffline && catalogFetchError === null && tab === 'movies' ? (
        sortedMovies.length === 0 ? (
          <StateView title={emptyCopy.title} body={emptyCopy.body} />
        ) : (
          <MoviesGrid
            heading={moviesGridHeading(sortedMovies.length)}
            movies={sortedMovies}
            pairing={pairing}
            onOpenMovie={onOpenMovie}
            onPlayOnTv={onPlayOnTv}
          />
        )
      ) : null}

      {!catalogLoading && !catalogOffline && catalogFetchError === null && tab === 'shows' ? (
        sortedShows.length === 0 ? (
          <StateView
            title="No TV shows yet"
            body="Add a TV folder in Plix on your PC, then scan your libraries."
          />
        ) : (
          <>
            <ShowsGrid
              heading={showsGridHeading(sortedShows.length)}
              shows={sortedShows}
              pairing={pairing}
              onOpenShow={handleOpenShowFromGrid}
            />
            {openShowId === null ? null : (
              <ShowsSection
                heading="Shows"
                shows={sortedShows.filter((show) => show.id === openShowId)}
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
                selectedEpisodeId={selectedEpisodeId}
                onOpenShow={(showId) => {
                  setOpenShowId((current) => (current === showId ? null : showId))
                  setSelectedEpisodeId(null)
                }}
                onSelectEpisode={(episodeId) => { setSelectedEpisodeId(episodeId); }}
                onPlayEpisode={(episodeId, episodeTitle) => { onPlay(episodeId, 'episode', episodeTitle); }
                }
              />
            )}
          </>
        )
      ) : null}

      {music === null ? null : (
        <View style={styles.musicBlock}>
          <Text style={styles.musicHeading}>{music.heading}</Text>
          {music.titles.map((title, index) => (
            <View key={music.playIds[index]} style={styles.musicRow}>
              <Text style={styles.musicTitle}>{title}</Text>
              <Button
                title="Play"
                onPress={() => { onPlay(music.playIds[index] ?? '', 'movie', title); }
                }
              />
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  )
}

function LibraryTabButton({
  label,
  active,
  onPress,
}: {
  label: string
  active: boolean
  onPress: () => void
}) {
  return (
    <Pressable
      style={[styles.tab, active ? styles.tabActive : null]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
    >
      <Text style={[styles.tabText, active ? styles.tabTextActive : null]}>
        {label}
      </Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    padding: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },
  screenTitle: {
    fontFamily: fonts.sans,
    fontSize: typography.size.display,
    fontWeight: '700',
    color: colors.text,
    marginBottom: spacing.xs,
  },
  serverName: {
    fontFamily: fonts.mono,
    fontSize: typography.size.caption,
    color: colors.textMuted,
    marginBottom: spacing.lg,
    textTransform: 'uppercase',
  },
  tabRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  tab: {
    flex: 1,
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
  },
  tabActive: {
    backgroundColor: colors.accentBg,
    borderColor: colors.accent,
  },
  tabText: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    color: colors.textMuted,
    fontWeight: '500',
  },
  tabTextActive: {
    color: colors.text,
    fontWeight: '600',
  },
  musicBlock: {
    marginTop: spacing.xl,
    paddingTop: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  musicHeading: {
    fontFamily: fonts.sans,
    fontSize: typography.size.title,
    fontWeight: '600',
    color: colors.text,
    marginBottom: spacing.md,
  },
  musicRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  musicTitle: {
    flex: 1,
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    color: colors.text,
    marginRight: spacing.sm,
  },
})
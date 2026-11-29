import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import {
  ActivityIndicator,
  Button,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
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
  showsSection,
  sortMoviesAz,
  sortShowsAz,
} from './libraryRows'
import {
  loadPairing,
  type KeyValueStore,
  type PairingState,
} from '../pairing/pairingStore'
import { createSecureStoreAdapter } from '../pairing/secureStoreAdapter'
import { colors, fonts, radius, spacing, typography } from '../theme/tokens'

type LibraryScreenProps = {
  onNeedPair: () => void
  onPlay: (mediaId: string, mediaKind: MediaKindDto, title: string) => void
  onPlayOnTv: (mediaId: string, mediaKind: MediaKindDto) => void
  onOpenMovie: (movieId: string, title: string) => void
  onOpenShow: (showId: string) => void
  initialOpenShowId?: string
  store?: KeyValueStore
}

export function LibraryScreen({
  onNeedPair,
  onPlay,
  onPlayOnTv,
  onOpenMovie,
  onOpenShow,
  initialOpenShowId,
  store,
}: LibraryScreenProps) {
  const [pairing, setPairing] = useState<PairingState | undefined>(undefined)
  const [tab, setTab] = useState<LibraryTab>(() =>
    libraryScreenInitialTab(initialOpenShowId),
  )
  const [openShowId, setOpenShowId] = useState<string | null>(() =>
    libraryScreenInitialOpenShowId(initialOpenShowId),
  )
  const [selectedEpisodeId, setSelectedEpisodeId] = useState<string | null>(null)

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
      setPairing(loaded)
    })()
    return () => {
      cancelled = true
    }
  }, [onNeedPair, store])

  const clientOpts = useMemo(() => {
    if (pairing === undefined || pairing === null) {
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
  const shows = showsSection(showsQuery.data ?? [])
  const music = musicSection(tracksQuery.data ?? [])
  const continueItems = continueQuery.data ?? []
  const loadingLibrary =
    moviesQuery.isPending || showsQuery.isPending || serverQuery.isPending
  const loadError =
    moviesQuery.isError || showsQuery.isError
      ? moviesQuery.error instanceof Error
        ? moviesQuery.error.message
        : showsQuery.error instanceof Error
          ? showsQuery.error.message
          : 'Failed to load library'
      : null

  if (pairing === undefined || pairing === null) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.accent} />
      </View>
    )
  }

  const serverName = serverQuery.data?.name ?? 'Library server'

  const handleOpenShowFromGrid = (showId: string) => {
    setOpenShowId(showId)
    onOpenShow(showId)
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.screenTitle}>Library</Text>
      <Text style={styles.serverName}>{serverName}</Text>

      <View style={styles.tabRow}>
        <LibraryTabButton
          label="Movies"
          active={tab === 'movies'}
          onPress={() => setTab('movies')}
        />
        <LibraryTabButton
          label="TV Shows"
          active={tab === 'shows'}
          onPress={() => setTab('shows')}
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

      {loadingLibrary ? <ActivityIndicator color={colors.accent} /> : null}
      {loadError !== null ? <Text style={styles.error}>{loadError}</Text> : null}

      {tab === 'movies' ? (
        <MoviesGrid
          heading={moviesGridHeading(sortedMovies.length)}
          movies={sortedMovies}
          pairing={pairing}
          onOpenMovie={onOpenMovie}
          onPlayOnTv={onPlayOnTv}
        />
      ) : (
        <>
          <ShowsGrid
            heading={showsGridHeading(sortedShows.length)}
            shows={sortedShows}
            pairing={pairing}
            onOpenShow={handleOpenShowFromGrid}
          />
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
              selectedEpisodeId={selectedEpisodeId}
              onOpenShow={(showId) => {
                setOpenShowId((current) => (current === showId ? null : showId))
                setSelectedEpisodeId(null)
              }}
              onSelectEpisode={(episodeId) => setSelectedEpisodeId(episodeId)}
              onPlayEpisode={(episodeId, episodeTitle) =>
                onPlay(episodeId, 'episode', episodeTitle)
              }
            />
          )}
        </>
      )}

      {music === null ? null : (
        <View style={styles.musicBlock}>
          <Text style={styles.musicHeading}>{music.heading}</Text>
          {music.titles.map((title, index) => (
            <View key={music.playIds[index]} style={styles.musicRow}>
              <Text style={styles.musicTitle}>{title}</Text>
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
  error: {
    color: colors.danger,
    marginBottom: spacing.sm,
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
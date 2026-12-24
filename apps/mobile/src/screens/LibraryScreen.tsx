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
import { StateView } from '../components/StateView'
import { createClient } from '../api/client'
import type { MediaKindDto, MovieDto, ShowDto, TrackDto } from '../api/types'
import { ContinueWatchingRow } from './ContinueWatchingRow'
import { MemoriesBrowseScreen } from './MemoriesBrowseScreen'
import { MoviesGrid } from './MoviesGrid'
import { ShowsGrid } from './ShowsGrid'
import {
  type LibraryTab,
  moviesGridHeading,
  musicSection,
  showsGridHeading,
  sortMoviesAz,
  sortShowsAz,
} from './libraryRows'
import {
  excludeOfficialPageFromLibraryContinueWatching,
  greekFreeTvBrowseSubtitle,
  greekFreeTvSectionLabel,
  shouldHideGreekFreeTvSection,
} from '../api/officialPagePlayback'
import { GreekFreeTvLibrarySection } from './GreekFreeTvLibrarySection'
import { loadWatchOnPreferences } from './watchOnPreferences'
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
  onOpenShow: (showId: string) => void
  onOpenMemoryPhoto: (memoryId: string) => void
  onPlayMemoryVideo: (memoryId: string, title: string) => void
  onOpenGreekFreeTvTitle: (titleId: string) => void
  store?: KeyValueStore
}

export function LibraryScreen({
  onNeedPair,
  onPlay,
  onPlayOnTv,
  onOpenMovie,
  onOpenShow,
  onOpenMemoryPhoto,
  onPlayMemoryVideo,
  onOpenGreekFreeTvTitle,
  store,
}: LibraryScreenProps) {
  const [pairing, setPairing] = useState<StoredPairing | undefined>(undefined)
  const [tab, setTab] = useState<LibraryTab>('movies')
  const [watchRegion, setWatchRegion] = useState('GR')

  useEffect(() => {
    let cancelled = false
    const wasCancelled = () => cancelled
    void (async () => {
      const kv = store ?? createSecureStoreAdapter()
      const loaded = await loadPairing(kv)
      if (wasCancelled()) {
        return
      }
      if (loaded === null) {
        onNeedPair()
        return
      }
      const prefs = await loadWatchOnPreferences(kv)
      if (wasCancelled()) {
        return
      }
      setPairing(loaded)
      setWatchRegion(prefs.region)
    })()
    return () => {
      cancelled = true
    }
  }, [onNeedPair, store])

  const showGreekFreeTvTab = !shouldHideGreekFreeTvSection(watchRegion)
  const deviceLocale = Intl.DateTimeFormat().resolvedOptions().locale
  const activeTab =
    tab === 'greekFreeTv' && !showGreekFreeTvTab ? 'movies' : tab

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
  const continueItems = excludeOfficialPageFromLibraryContinueWatching(
    continueQuery.data ?? [],
  )

  const catalogLoading =
    activeTab === 'memories'
      ? false
      : activeTab === 'movies'
        ? moviesQuery.isLoading
        : showsQuery.isLoading
  const catalogOffline =
    activeTab === 'memories'
      ? false
      : activeTab === 'movies'
        ? moviesQuery.isError && isLikelyNetworkError(moviesQuery.error)
        : showsQuery.isError && isLikelyNetworkError(showsQuery.error)
  const catalogFetchError =
    activeTab === 'memories'
      ? null
      : activeTab === 'movies'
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

  const libraryHeader = (
    <>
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
        <LibraryTabButton
          label="Memories"
          active={tab === 'memories'}
          onPress={() => { setTab('memories'); }}
        />
        {showGreekFreeTvTab ? (
          <LibraryTabButton
            label={greekFreeTvSectionLabel(deviceLocale)}
            active={tab === 'greekFreeTv'}
            onPress={() => { setTab('greekFreeTv'); }}
          />
        ) : null}
      </View>
    </>
  )

  if (activeTab === 'greekFreeTv' && showGreekFreeTvTab) {
    return (
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        {libraryHeader}
        <Text style={styles.greekBrowseSubtitle}>{greekFreeTvBrowseSubtitle()}</Text>
        <GreekFreeTvLibrarySection
          pairing={pairing}
          watchRegion={watchRegion}
          onOpenTitle={onOpenGreekFreeTvTitle}
        />
      </ScrollView>
    )
  }

  if (activeTab === 'memories') {
    return (
      <View style={[styles.container, styles.memoriesLayout]}>
        <View style={styles.memoriesHeader}>{libraryHeader}</View>
        <MemoriesBrowseScreen
          pairing={pairing}
          onOpenPhoto={onOpenMemoryPhoto}
          onPlayVideo={onPlayMemoryVideo}
        />
      </View>
    )
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {libraryHeader}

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
          title={activeTab === 'movies' ? "Couldn't load movies" : "Couldn't load TV shows"}
          body={catalogFetchError}
          action={{
            label: 'Retry',
            onPress: retryCatalog,
          }}
        />
      ) : null}

      {!catalogLoading && !catalogOffline && catalogFetchError === null && activeTab === 'movies' ? (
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

      {!catalogLoading && !catalogOffline && catalogFetchError === null && activeTab === 'shows' ? (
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
              onOpenShow={onOpenShow}
            />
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
  memoriesLayout: {
    padding: spacing.lg,
    paddingBottom: spacing.lg,
  },
  memoriesHeader: {
    marginBottom: spacing.sm,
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
  greekBrowseSubtitle: {
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    color: colors.textMuted,
    marginBottom: spacing.md,
  },
  tab: {
    flexGrow: 1,
    flexBasis: 0,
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
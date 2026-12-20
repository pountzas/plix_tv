import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ActivityIndicator,
  ImageBackground,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { StateView } from '../components/StateView'
import { createClient } from '../api/client'
import type { MediaKindDto, PlixClient } from '../api/types'
import {
  loadPairing,
  type KeyValueStore,
  type StoredPairing,
} from '../pairing/pairingStore'
import { createSecureStoreAdapter } from '../pairing/secureStoreAdapter'
import { colors, fonts, radius, spacing, typography } from '../theme/tokens'
import { libraryLoadingCopy } from './libraryState'
import { moviePosterSource } from './libraryRows'
import {
  formatAudioFileLine,
  formatMovieDetailChips,
  formatMovieHeaderMeta,
  formatSubtitleLanguages,
  formatVideoFileLine,
  movieResumeButtonLabel,
  resolveLibraryName,
  shouldShowMovieResume,
} from './movieDetail'
import { WatchOnRow } from './WatchOnRow'
import { TitleVersionPickerSection } from './TitleVersionPickerSection'
import type { TitlePlayHandler } from './useTitleVersions'
import { useTitleVersions } from './useTitleVersions'

type MovieDetailScreenProps = {
  movieId: string
  title: string
  onBack: () => void
  onNeedPair: () => void
  onPlay: TitlePlayHandler
  onPlayOnTv: (mediaId: string, mediaKind: MediaKindDto) => void
  store?: KeyValueStore
  client?: PlixClient
}

export function MovieDetailScreen({
  movieId,
  title: fallbackTitle,
  onBack,
  onNeedPair,
  onPlay,
  onPlayOnTv,
  store,
  client: clientOverride,
}: MovieDetailScreenProps) {
  const [pairing, setPairing] = useState<StoredPairing | undefined>(undefined)
  const pairingLoadAliveRef = useRef(true)

  useEffect(() => {
    if (clientOverride !== undefined) {
      return
    }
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
  }, [clientOverride, onNeedPair, store])

  const client = useMemo(() => {
    if (clientOverride !== undefined) {
      return clientOverride
    }
    if (pairing === undefined) {
      return null
    }
    return createClient({
      baseUrl: pairing.baseUrl,
      token: pairing.token,
      certSha256: pairing.certSha256,
    })
  }, [clientOverride, pairing])

  const movieQuery = useQuery({
    queryKey: ['movie', pairing?.baseUrl, pairing?.token, movieId],
    enabled: client !== null,
    queryFn: async () => {
      if (client === null) {
        throw new Error('client not ready')
      }
      return client.getMovie(movieId)
    },
  })

  const titleVersions = useTitleVersions(client, 'movie', movieId)

  const librariesQuery = useQuery({
    queryKey: ['libraries', pairing?.baseUrl, pairing?.token],
    enabled: client !== null,
    queryFn: async () => {
      if (client === null) {
        throw new Error('client not ready')
      }
      return client.listLibraries()
    },
  })

  if (client === null) {
    return (
      <View style={styles.centered}>
        <StateView
          icon={<ActivityIndicator color={colors.accent} />}
          body={libraryLoadingCopy()}
        />
      </View>
    )
  }

  if (movieQuery.isPending) {
    return (
      <View style={styles.centered}>
        <StateView
          icon={<ActivityIndicator color={colors.accent} />}
          body={libraryLoadingCopy()}
        />
      </View>
    )
  }

  if (movieQuery.isError) {
    return (
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <Pressable onPress={onBack} accessibilityRole="button">
          <Text style={styles.back}>Back</Text>
        </Pressable>
        <StateView title="Couldn't load movie" body="Check your connection and try again." />
      </ScrollView>
    )
  }

  const movie = movieQuery.data
  const headerTitle = movie.title.trim() !== '' ? movie.title : fallbackTitle
  const meta = formatMovieHeaderMeta(movie.year, movie.durationMs)
  const primaryAudio = movie.audioTracks.at(0)
  const chips = formatMovieDetailChips(movie.video, primaryAudio)
  const libraryName =
    librariesQuery.data === undefined
      ? null
      : resolveLibraryName(movie.libraryId, librariesQuery.data)
  const videoLine = formatVideoFileLine(movie.video)
  const audioLine = formatAudioFileLine(primaryAudio)
  const subtitleLine = formatSubtitleLanguages(movie.subtitleTracks)
  const showResume = shouldShowMovieResume(movie.progressMs)
  const posterSource =
    pairing !== undefined ? moviePosterSource(movie, pairing) : null

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Pressable onPress={onBack} accessibilityRole="button">
        <Text style={styles.back}>Back</Text>
      </Pressable>

      <View style={styles.hero}>
        {posterSource !== null ? (
          // SDK 58 deprecates ImageBackground; keep until we redesign the hero layout (#318).
          // eslint-disable-next-line @typescript-eslint/no-deprecated -- intentional until hero redesign
          <ImageBackground source={posterSource} style={styles.heroBackdrop} resizeMode="cover">
            <View style={styles.heroScrim} />
          </ImageBackground>
        ) : (
          <View style={styles.heroScrimOnly} />
        )}
        <View style={styles.heroBody}>
          <Text style={styles.title}>{headerTitle}</Text>
          {meta !== '' ? <Text style={styles.meta}>{meta}</Text> : null}
        </View>
      </View>

      {chips.length > 0 ? (
        <View style={styles.chipRow}>
          {chips.map((chip) => (
            <View key={chip} style={styles.chip}>
              <Text style={styles.chipText}>{chip}</Text>
            </View>
          ))}
        </View>
      ) : null}

      <View style={styles.actions}>
        {showResume && movie.progressMs !== null ? (
          <Pressable
            style={styles.primaryButton}
            accessibilityRole="button"
            onPress={() => {
              titleVersions.playTitle(
                onPlay,
                headerTitle,
                movie.progressMs ?? undefined,
              )
            }}
          >
            <Text style={styles.primaryButtonText}>
              {movieResumeButtonLabel(movie.progressMs)}
            </Text>
          </Pressable>
        ) : null}
        <Pressable
          style={showResume ? styles.secondaryButton : styles.primaryButton}
          accessibilityRole="button"
          onPress={() => {
            titleVersions.playTitle(onPlay, headerTitle, 0)
          }}
        >
          <Text
            style={showResume ? styles.secondaryButtonText : styles.primaryButtonText}
          >
            Play from start
          </Text>
        </Pressable>
        <Pressable
          style={styles.secondaryButton}
          accessibilityRole="button"
          onPress={() => {
            onPlayOnTv(movie.id, 'movie')
          }}
        >
          <Text style={styles.secondaryButtonText}>Play on TV</Text>
        </Pressable>
      </View>

      {titleVersions.showVersionPicker ? (
        <TitleVersionPickerSection
          titleLabel={headerTitle}
          versions={titleVersions.versions}
          playModeById={titleVersions.playModeById}
          selectedVersionId={titleVersions.selectedVersionId}
          defaultVersionId={titleVersions.defaultVersionId}
          onSelectVersionId={titleVersions.setSelectedVersionId}
          onPlaySelected={() => {
            titleVersions.playTitle(
              onPlay,
              headerTitle,
              showResume ? (movie.progressMs ?? undefined) : 0,
            )
          }}
        />
      ) : null}

      {pairing !== undefined ? (
        <WatchOnRow
          mediaKind="movie"
          mediaId={movieId}
          client={client}
          pairing={pairing}
          store={store}
        />
      ) : null}

      <View style={styles.fileSection}>
        <Text style={styles.sectionTitle}>File</Text>
        <FileRow label="Name" value={movie.fileName} />
        <FileRow label="Video" value={videoLine} />
        <FileRow label="Audio" value={audioLine} />
        <FileRow label="Subtitles" value={subtitleLine} />
        <FileRow label="Library" value={libraryName} />
      </View>
    </ScrollView>
  )
}

function FileRow({ label, value }: { label: string; value: string | null }) {
  if (value === null || value.trim() === '') {
    return null
  }
  return (
    <View style={styles.fileRow}>
      <Text style={styles.fileLabel}>{label}</Text>
      <Text style={styles.fileValue}>{value}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    paddingBottom: spacing.xxl,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },
  back: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    color: colors.accent,
    marginBottom: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
  },
  hero: {
    position: 'relative',
    minHeight: 220,
    marginBottom: spacing.lg,
    overflow: 'hidden',
  },
  heroBackdrop: {
    ...StyleSheet.absoluteFill,
  },
  heroScrim: {
    flex: 1,
    backgroundColor: 'rgba(14, 15, 19, 0.82)',
  },
  heroScrimOnly: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.surfaceRaised,
  },
  heroBody: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xl,
    justifyContent: 'flex-end',
    minHeight: 220,
  },
  title: {
    fontFamily: fonts.sans,
    fontSize: typography.size.display,
    fontWeight: '700',
    color: colors.text,
    marginBottom: spacing.xs,
  },
  meta: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    color: colors.textMuted,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.lg,
  },
  chip: {
    borderRadius: radius.full,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  chipText: {
    fontFamily: fonts.mono,
    fontSize: typography.size.caption,
    color: colors.text,
    fontWeight: '600',
  },
  actions: {
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
    marginBottom: spacing.xl,
  },
  primaryButton: {
    backgroundColor: colors.accent,
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
  },
  primaryButtonText: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    fontWeight: '600',
    color: colors.bg,
  },
  secondaryButton: {
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  secondaryButtonText: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    fontWeight: '600',
    color: colors.text,
  },
  fileSection: {
    paddingHorizontal: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingTop: spacing.lg,
    gap: spacing.md,
  },
  sectionTitle: {
    fontFamily: fonts.sans,
    fontSize: typography.size.title,
    fontWeight: '700',
    color: colors.text,
    marginBottom: spacing.xs,
  },
  fileRow: {
    gap: spacing.xs,
  },
  fileLabel: {
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    color: colors.textMuted,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  fileValue: {
    fontFamily: fonts.mono,
    fontSize: typography.size.body,
    color: colors.text,
  },
})
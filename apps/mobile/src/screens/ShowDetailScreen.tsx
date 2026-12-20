import { useQuery } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { StateView } from '../components/StateView'
import { createClient } from '../api/client'
import type {
  EpisodeDto,
  MediaKindDto,
  MediaVersionDto,
  PlixClient,
  SeasonSummaryDto,
} from '../api/types'
import {
  loadPairing,
  type KeyValueStore,
  type StoredPairing,
} from '../pairing/pairingStore'
import { createSecureStoreAdapter } from '../pairing/secureStoreAdapter'
import { colors, fonts, radius, spacing, typography } from '../theme/tokens'
import { PosterTile } from './MoviesGrid'
import { libraryLoadingCopy } from './libraryState'
import {
  episodeListHeading,
  episodeRowTag,
  episodeRowTitle,
  episodesForSeason,
  findEpisodeById,
  formatShowMeta,
  isEpisodePlayable,
  resumeButtonLabel,
} from './showDetail'
import { shouldShowVersionPicker } from '../player/mediaVersions'
import { resolveTitlePlaybackMediaId } from '../player/resolveTitlePlayback'
import { TitleVersionPickerSheet } from './TitleVersionPickerSheet'
import { WatchOnRow } from './WatchOnRow'
import type { TitlePlayHandler } from './useTitleVersions'

type ShowDetailScreenProps = {
  showId: string
  onBack: () => void
  onNeedPair: () => void
  onPlay: TitlePlayHandler
  onPlayOnTv: (mediaId: string, mediaKind: MediaKindDto) => void
  store?: KeyValueStore
  client?: PlixClient
}

// fallow-ignore-next-line complexity -- screen composes pairing, queries, and episode list; EpisodeRow handles row UI
export function ShowDetailScreen({
  showId,
  onBack,
  onNeedPair,
  onPlay,
  onPlayOnTv,
  store,
  client: clientOverride,
}: ShowDetailScreenProps) {
  const [pairing, setPairing] = useState<StoredPairing | undefined>(undefined)
  const [selectedSeason, setSelectedSeason] = useState<number | null>(null)
  const [episodeVersionPick, setEpisodeVersionPick] = useState<{
    episode: EpisodeDto
    startPositionMs?: number
    versions: MediaVersionDto[]
  } | null>(null)
  const pairingLoadAliveRef = useRef(true)
  const playRequestAliveRef = useRef(true)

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

  useEffect(() => {
    playRequestAliveRef.current = true
    return () => {
      playRequestAliveRef.current = false
    }
  }, [])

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

  const requestEpisodePlay = useCallback(
    async (episode: EpisodeDto, startPositionMs?: number) => {
      if (client === null) {
        return
      }
      let versions: MediaVersionDto[] = []
      try {
        versions = await client.listEpisodeVersions(episode.id)
      } catch {
        versions = []
      }
      if (!playRequestAliveRef.current) {
        return
      }
      if (shouldShowVersionPicker(versions)) {
        setEpisodeVersionPick({ episode, startPositionMs, versions })
        return
      }
      const playbackMediaId = resolveTitlePlaybackMediaId(episode.id, versions)
      onPlay(
        playbackMediaId,
        'episode',
        episodeRowTitle(episode),
        startPositionMs,
        episode.id,
      )
    },
    [client, onPlay],
  )

  const showQuery = useQuery({
    queryKey: ['show', pairing?.baseUrl, pairing?.token, showId],
    enabled: client !== null,
    queryFn: async () => {
      if (client === null) {
        throw new Error('client not ready')
      }
      return client.getShow(showId)
    },
  })

  const episodesQuery = useQuery({
    queryKey: ['show-episodes', pairing?.baseUrl, pairing?.token, showId],
    enabled: client !== null,
    queryFn: async () => {
      if (client === null) {
        throw new Error('client not ready')
      }
      return client.listShowEpisodes(showId)
    },
  })

  const seasonNumbers = useMemo(() => {
    const seasons: SeasonSummaryDto[] = showQuery.data?.seasons ?? []
    if (seasons.length > 0) {
      return seasons.map((season) => season.seasonNumber)
    }
    const fromEpisodes = [
      ...new Set((episodesQuery.data ?? []).map((ep) => ep.seasonNumber)),
    ]
    return fromEpisodes.sort((a, b) => a - b)
  }, [showQuery.data?.seasons, episodesQuery.data])

  const defaultSeason = seasonNumbers.at(0) ?? 1
  const activeSeason = selectedSeason ?? defaultSeason

  const visibleEpisodes = useMemo(
    () => episodesForSeason(episodesQuery.data ?? [], activeSeason),
    [episodesQuery.data, activeSeason],
  )

  const resumeEpisodeCandidate = findEpisodeById(
    episodesQuery.data ?? [],
    showQuery.data?.resumeEpisodeId,
  )
  const resumeEpisode =
    resumeEpisodeCandidate !== null && isEpisodePlayable(resumeEpisodeCandidate)
      ? resumeEpisodeCandidate
      : null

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

  if (showQuery.isPending || episodesQuery.isPending) {
    return (
      <View style={styles.centered}>
        <StateView
          icon={<ActivityIndicator color={colors.accent} />}
          body={libraryLoadingCopy()}
        />
      </View>
    )
  }

  if (showQuery.isError || episodesQuery.isError) {
    return (
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <Pressable onPress={onBack} accessibilityRole="button">
          <Text style={styles.back}>Back</Text>
        </Pressable>
        <StateView title="Couldn't load show" body="Check your connection and try again." />
      </ScrollView>
    )
  }

  const show = showQuery.data
  const meta = formatShowMeta(
    show.seasonCount,
    show.episodeCount,
    show.expectedEpisodeCount,
  )

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Pressable onPress={onBack} accessibilityRole="button">
        <Text style={styles.back}>Back</Text>
      </Pressable>

      <View style={styles.header}>
        {pairing !== undefined ? (
          <View style={styles.posterWrap}>
            <PosterTile
              title={show.title}
              posterUrl={show.posterUrl}
              pairing={pairing}
            />
          </View>
        ) : null}
        <View style={styles.headerText}>
          <Text style={styles.title}>{show.title}</Text>
          {meta !== '' ? <Text style={styles.meta}>{meta}</Text> : null}
          {resumeEpisode !== null ? (
            <Pressable
              style={styles.primaryButton}
              accessibilityRole="button"
              onPress={() => {
                void requestEpisodePlay(resumeEpisode, resumeEpisode.progressMs)
              }}
            >
              <Text style={styles.primaryButtonText}>
                {resumeButtonLabel(resumeEpisode)}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {pairing !== undefined ? (
        <WatchOnRow
          mediaKind="show"
          mediaId={showId}
          client={client}
          pairing={pairing}
          store={store}
        />
      ) : null}

      {seasonNumbers.length > 0 ? (
        <View style={styles.seasonTabs}>
          {seasonNumbers.map((seasonNumber) => (
            <Pressable
              key={seasonNumber}
              style={[
                styles.seasonTab,
                seasonNumber === activeSeason ? styles.seasonTabActive : null,
              ]}
              accessibilityRole="tab"
              accessibilityState={{ selected: seasonNumber === activeSeason }}
              onPress={() => { setSelectedSeason(seasonNumber); }}
            >
              <Text
                style={[
                  styles.seasonTabText,
                  seasonNumber === activeSeason ? styles.seasonTabTextActive : null,
                ]}
              >
                Season {seasonNumber}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      <View style={styles.episodeList}>
        {visibleEpisodes.map((episode) => (
          <EpisodeRow
            key={episode.id}
            episode={episode}
            onRequestPlay={requestEpisodePlay}
            onPlayOnTv={onPlayOnTv}
          />
        ))}
      </View>
      {episodeVersionPick !== null && (
        <TitleVersionPickerSheet
          visible
          client={client}
          mediaKind="episode"
          titleId={episodeVersionPick.episode.id}
          titleLabel={episodeRowTitle(episodeVersionPick.episode)}
          startPositionMs={episodeVersionPick.startPositionMs}
          initialVersions={episodeVersionPick.versions}
          onPlay={onPlay}
          onDismiss={() => {
            setEpisodeVersionPick(null)
          }}
        />
      )}
    </ScrollView>
  )
}

function EpisodeRow({
  episode,
  onRequestPlay,
  onPlayOnTv,
}: {
  episode: EpisodeDto
  onRequestPlay: (episode: EpisodeDto, startPositionMs?: number) => void
  onPlayOnTv: ShowDetailScreenProps['onPlayOnTv']
}) {
  const tag = episodeRowTag(episode)
  const rowContent = (
    <>
      <Text
        style={[styles.episodeCode, episode.missing ? styles.episodeTextMuted : null]}
      >
        E{episode.episodeNumber}
      </Text>
      <View style={styles.episodeMain}>
        <Text
          style={[styles.episodeTitle, episode.missing ? styles.episodeTextMuted : null]}
        >
          {episodeListHeading(episode)}
        </Text>
        <Text style={styles.episodeSubtitle}>{episodeRowTitle(episode)}</Text>
      </View>
      {tag !== null ? (
        <Text
          style={[
            styles.episodeTag,
            tag === 'Watched'
              ? styles.episodeTagWatched
              : tag === 'Missing'
                ? styles.episodeTagMissing
                : styles.episodeTagResume,
          ]}
        >
          {tag}
        </Text>
      ) : null}
    </>
  )

  if (!isEpisodePlayable(episode)) {
    return (
      <View
        style={[styles.episodeRow, styles.episodeRowMissing]}
        accessible
        accessibilityLabel={`${episodeRowTitle(episode)}, Missing`}
        accessibilityState={{ disabled: true }}
      >
        {rowContent}
      </View>
    )
  }

  return (
    <Pressable
      style={styles.episodeRow}
      accessibilityRole="button"
      onPress={() => {
        onRequestPlay(episode)
      }}
      onLongPress={() => {
        onPlayOnTv(episode.id, 'episode')
      }}
    >
      {rowContent}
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
  back: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    color: colors.accent,
    marginBottom: spacing.md,
  },
  header: {
    flexDirection: 'row',
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  posterWrap: {
    width: 120,
  },
  headerText: {
    flex: 1,
    justifyContent: 'center',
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
    marginBottom: spacing.md,
  },
  primaryButton: {
    backgroundColor: colors.accent,
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    alignSelf: 'flex-start',
  },
  primaryButtonText: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    fontWeight: '600',
    color: colors.bg,
  },
  seasonTabs: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  seasonTab: {
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  seasonTabActive: {
    borderColor: colors.accent,
    backgroundColor: colors.accentBg,
  },
  seasonTabText: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    color: colors.textMuted,
    fontWeight: '500',
  },
  seasonTabTextActive: {
    color: colors.text,
    fontWeight: '600',
  },
  episodeList: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  episodeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    gap: spacing.sm,
  },
  episodeRowMissing: {
    opacity: 0.85,
  },
  episodeTextMuted: {
    color: colors.textMuted,
  },
  episodeCode: {
    fontFamily: fonts.mono,
    fontSize: typography.size.caption,
    color: colors.textMuted,
    width: 28,
  },
  episodeMain: {
    flex: 1,
  },
  episodeTitle: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    fontWeight: '600',
    color: colors.text,
  },
  episodeSubtitle: {
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    color: colors.textMuted,
    marginTop: spacing.xs,
  },
  episodeTag: {
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    fontWeight: '600',
  },
  episodeTagWatched: {
    color: colors.textMuted,
  },
  episodeTagResume: {
    color: colors.accent,
  },
  episodeTagMissing: {
    color: colors.textMuted,
  },
})
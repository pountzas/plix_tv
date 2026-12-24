import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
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
import type { GreekFreeTvChannelDto } from '../api/types'
import type { PairingState } from '../pairing/pairingStore'
import {
  filterGreekFreeTvContinueWatching,
  greekFreeTvContinueSectionSubtitle,
  OPENS_IN_BROWSER_BADGE_LABEL,
  officialContinueEpisodeLine,
  officialPlayButtonLabel,
} from '../api/officialPagePlayback'
import { colors, fonts, radius, spacing, typography } from '../theme/tokens'
import {
  channelChipLabel,
  channelFiltersForCatalog,
  distinctChannelCount,
  filterChipLabel,
  filterGreekFreeTvCatalog,
  greekFreeTvShowsHeading,
  type GreekFreeTvChannelFilter,
} from './greekFreeTvBrowse'
import { StateView } from '../components/StateView'
import { PosterTile } from './MoviesGrid'

type GreekFreeTvLibrarySectionProps = {
  pairing: Exclude<PairingState, null>
  watchRegion: string
  onOpenTitle: (titleId: string) => void
}

export function GreekFreeTvLibrarySection({
  pairing,
  watchRegion,
  onOpenTitle,
}: GreekFreeTvLibrarySectionProps) {
  const [channelFilter, setChannelFilter] =
    useState<GreekFreeTvChannelFilter>('all')
  const queryClient = useQueryClient()
  const clientOpts = {
    baseUrl: pairing.baseUrl,
    token: pairing.token,
    certSha256: pairing.certSha256,
  }

  const catalogQuery = useQuery({
    queryKey: ['greek-free-tv', watchRegion, pairing.token],
    queryFn: () => createClient(clientOpts).listGreekFreeTvChannels(watchRegion),
  })

  const continueQuery = useQuery({
    queryKey: ['continue-watching', pairing.token],
    queryFn: () => createClient(clientOpts).getContinueWatching(),
  })

  const catalog = useMemo(
    () => catalogQuery.data ?? [],
    [catalogQuery.data],
  )
  const catalogById = useMemo(
    () => new Map(catalog.map((row) => [row.id, row])),
    [catalog],
  )
  const chips = useMemo(() => channelFiltersForCatalog(catalog), [catalog])
  const visible = useMemo(
    () => filterGreekFreeTvCatalog(catalog, channelFilter),
    [catalog, channelFilter],
  )
  const continueItems = useMemo(() => {
    const rows = filterGreekFreeTvContinueWatching(continueQuery.data ?? [])
    if (channelFilter === 'all') {
      return rows
    }
    const allowed = new Set(
      catalog
        .filter((row) => row.channelId === channelFilter)
        .map((row) => row.id),
    )
    return rows.filter((row) => allowed.has(row.mediaId))
  }, [continueQuery.data, channelFilter, catalog])

  const markWatched = useMutation({
    mutationFn: async (mediaId: string) => {
      await createClient(clientOpts).putOfficialPageProgress(mediaId, {
        watched: true,
      })
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['continue-watching'] })
      void queryClient.invalidateQueries({ queryKey: ['greek-free-tv'] })
    },
  })

  if (catalogQuery.isLoading) {
    return <ActivityIndicator color={colors.accent} style={styles.loader} />
  }

  if (catalogQuery.isError) {
    return (
      <StateView
        title="Couldn't load Greek free TV"
        body="Check your connection and try again."
        action={{
          label: 'Retry',
          onPress: () => { void catalogQuery.refetch(); },
        }}
      />
    )
  }

  const continueHint = greekFreeTvContinueSectionSubtitle()

  return (
    <View>
      <View style={styles.chipRow}>
        {chips.map((chip) => (
          <Pressable
            key={chip}
            style={[
              styles.chip,
              channelFilter === chip ? styles.chipActive : null,
            ]}
            onPress={() => { setChannelFilter(chip); }}
          >
            <Text style={styles.chipText}>{filterChipLabel(chip)}</Text>
          </Pressable>
        ))}
      </View>

      {continueItems.length > 0 ? (
        <View style={styles.continueBlock}>
          <Text style={styles.continueHeading}>Continue watching</Text>
          <Text style={styles.continueSubtitle}>{continueHint}</Text>
          <FlatList
            horizontal
            data={continueItems}
            keyExtractor={(item) => item.mediaId}
            renderItem={({ item }) => {
              const row = catalogById.get(item.mediaId)
              const playLabel =
                row != null
                  ? officialPlayButtonLabel(row.channelId, row.officialPageUrl)
                  : 'Play in the system browser'
              const episodeLine = officialContinueEpisodeLine(item)
              return (
                <View style={styles.continueCard}>
                  <View style={styles.posterWrap}>
                    <PosterTile
                      title={item.title}
                      posterUrl={item.posterUrl ?? null}
                      pairing={pairing}
                    />
                    <Text style={styles.opensBadge}>
                      {OPENS_IN_BROWSER_BADGE_LABEL}
                    </Text>
                  </View>
                  <Text style={styles.continueTitle} numberOfLines={2}>
                    {item.title}
                  </Text>
                  {episodeLine != null ? (
                    <Text style={styles.continueEpisode} numberOfLines={2}>
                      {episodeLine}
                    </Text>
                  ) : null}
                  <Button
                    title={playLabel}
                    onPress={() => {
                      if (row != null) {
                        onOpenTitle(row.id)
                      }
                    }}
                  />
                  <Button
                    title="Mark as watched"
                    onPress={() => { markWatched.mutate(item.mediaId); }}
                  />
                </View>
              )
            }}
          />
        </View>
      ) : null}

      {visible.length === 0 ? (
        <Text style={styles.emptyCopy}>
          No titles yet. Add a Greek free TV library and refresh it on your PC.
        </Text>
      ) : (
        <>
          <Text style={styles.showsTitle}>Shows</Text>
          <Text style={styles.showsCounts}>
            {greekFreeTvShowsHeading(
              catalog.length,
              distinctChannelCount(catalog),
            )}
          </Text>
          <FlatList
            data={visible}
            keyExtractor={(item) => item.id}
            scrollEnabled={false}
            renderItem={({ item }) => (
              <CatalogRow
                item={item}
                pairing={pairing}
                onOpenTitle={onOpenTitle}
              />
            )}
          />
        </>
      )}
    </View>
  )
}

function CatalogRow({
  item,
  pairing,
  onOpenTitle,
}: {
  item: GreekFreeTvChannelDto
  pairing: Exclude<PairingState, null>
  onOpenTitle: (id: string) => void
}) {
  return (
    <Pressable
      style={styles.row}
      onPress={() => { onOpenTitle(item.id); }}
      accessibilityRole="button"
      accessibilityLabel={`Open ${item.title}`}
    >
      <View style={styles.rowPoster}>
        <PosterTile
          title={item.title}
          posterUrl={
            item.posterImageId != null
              ? `/images/${encodeURIComponent(item.posterImageId)}`
              : null
          }
          pairing={pairing}
        />
      </View>
      <View style={styles.rowBody}>
        <Text style={styles.rowTitle} numberOfLines={2}>
          {item.title}
        </Text>
        <Text style={styles.rowMeta} numberOfLines={1}>
          {channelChipLabel(item.channelId)}
        </Text>
      </View>
      <Text style={styles.chevron} importantForAccessibility="no-hide-descendants">
        ›
      </Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  loader: { marginVertical: spacing.lg },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: {
    borderColor: colors.accent,
    backgroundColor: colors.accentBg,
  },
  chipText: {
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    color: colors.text,
  },
  continueBlock: { marginBottom: spacing.lg },
  continueHeading: {
    fontFamily: fonts.sans,
    fontWeight: '600',
    marginBottom: spacing.xs,
    color: colors.text,
  },
  continueSubtitle: {
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    color: colors.textMuted,
    marginBottom: spacing.sm,
  },
  continueCard: {
    width: 140,
    marginRight: spacing.md,
    gap: spacing.xs,
  },
  posterWrap: { position: 'relative' },
  opensBadge: {
    position: 'absolute',
    top: spacing.xs,
    right: spacing.xs,
    fontFamily: fonts.sans,
    fontSize: 10,
    fontWeight: '600',
    color: '#fff',
    backgroundColor: 'rgba(0,0,0,0.72)',
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: 'hidden',
  },
  continueTitle: {
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    color: colors.text,
  },
  continueEpisode: {
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    color: colors.textMuted,
  },
  showsTitle: {
    fontFamily: fonts.sans,
    fontWeight: '600',
    fontSize: typography.size.body,
    color: colors.text,
    marginBottom: spacing.xs,
  },
  showsCounts: {
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    color: colors.textMuted,
    marginBottom: spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowPoster: { width: 56 },
  rowBody: { flex: 1 },
  rowTitle: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    color: colors.text,
    fontWeight: '500',
  },
  rowMeta: {
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    color: colors.textMuted,
    marginTop: 2,
  },
  chevron: {
    fontFamily: fonts.sans,
    fontSize: 22,
    color: colors.textMuted,
    paddingHorizontal: spacing.xs,
  },
  emptyCopy: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    color: colors.textMuted,
    marginTop: spacing.md,
  },
})
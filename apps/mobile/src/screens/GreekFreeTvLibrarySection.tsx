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
  greekFreeTvSectionLabel,
} from '../api/officialPagePlayback'
import { colors, fonts, radius, spacing, typography } from '../theme/tokens'
import {
  channelChipLabel,
  channelFiltersForCatalog,
  filterGreekFreeTvCatalog,
  type GreekFreeTvChannelFilter,
} from './greekFreeTvBrowse'
import { StateView } from '../components/StateView'
import { PosterTile } from './MoviesGrid'

type GreekFreeTvLibrarySectionProps = {
  pairing: Exclude<PairingState, null>
  watchRegion: string
  locale: string
  onOpenTitle: (titleId: string) => void
}

export function GreekFreeTvLibrarySection({
  pairing,
  watchRegion,
  locale,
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

  return (
    <View>
      <Text style={styles.heading}>{greekFreeTvSectionLabel(locale)}</Text>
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
            <Text style={styles.chipText}>
              {chip === 'all' ? 'All' : channelChipLabel(chip)}
            </Text>
          </Pressable>
        ))}
      </View>

      {continueItems.length > 0 ? (
        <View style={styles.continueBlock}>
          <Text style={styles.continueHeading}>Continue watching</Text>
          <FlatList
            horizontal
            data={continueItems}
            keyExtractor={(item) => item.mediaId}
            renderItem={({ item }) => (
              <View style={styles.continueCard}>
                <Text style={styles.continueTitle} numberOfLines={2}>
                  {item.title}
                </Text>
                <Button
                  title="Play"
                  onPress={() => {
                    const row = catalog.find((c) => c.id === item.mediaId)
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
            )}
          />
        </View>
      ) : null}

      {visible.length === 0 ? (
        <Text style={styles.emptyCopy}>
          No titles yet. Add a Greek free TV library and refresh it on your PC.
        </Text>
      ) : (
        <FlatList
          data={visible}
          keyExtractor={(item) => item.id}
          numColumns={2}
          scrollEnabled={false}
          columnWrapperStyle={styles.gridRow}
          renderItem={({ item }) => (
            <CatalogTile item={item} pairing={pairing} onOpenTitle={onOpenTitle} />
          )}
        />
      )}
    </View>
  )
}

function CatalogTile({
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
      style={styles.tile}
      onPress={() => { onOpenTitle(item.id); }}
      accessibilityRole="button"
      accessibilityLabel={`Open ${item.title}`}
    >
      <PosterTile
        title={item.title}
        posterUrl={
          item.posterImageId != null
            ? `/images/${encodeURIComponent(item.posterImageId)}`
            : null
        }
        pairing={pairing}
      />
      <Text style={styles.tileTitle} numberOfLines={2}>
        {item.title}
      </Text>
      <Text style={styles.tileMeta}>{channelChipLabel(item.channelId)}</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  loader: { marginVertical: spacing.lg },
  heading: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    fontWeight: '600',
    color: colors.text,
    marginBottom: spacing.sm,
  },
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
    marginBottom: spacing.sm,
    color: colors.text,
  },
  continueCard: {
    width: 140,
    marginRight: spacing.md,
    gap: spacing.xs,
  },
  continueTitle: {
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    color: colors.text,
  },
  gridRow: { gap: spacing.md },
  tile: {
    flex: 1,
    marginBottom: spacing.lg,
    maxWidth: '48%',
  },
  tileTitle: {
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    color: colors.text,
    marginTop: spacing.xs,
  },
  tileMeta: {
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    color: colors.textMuted,
  },
  emptyCopy: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    color: colors.textMuted,
    marginTop: spacing.md,
  },
})
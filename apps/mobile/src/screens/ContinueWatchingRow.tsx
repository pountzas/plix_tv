import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native'
import type { ContinueWatchingItemDto, MediaKindDto } from '../api/types'
import type { PairingState } from '../pairing/pairingStore'
import { colors, fonts, radius, spacing, typography } from '../theme/tokens'
import { PosterTile } from './MoviesGrid'
import { continueWatchingCardTitle, progressFraction } from './libraryRows'

type ContinueWatchingRowProps = {
  items: ContinueWatchingItemDto[]
  pairing: Exclude<PairingState, null>
  onResume: (mediaId: string, mediaKind: MediaKindDto, title: string) => void
  onPlayOnTv: (mediaId: string, mediaKind: MediaKindDto) => void
}

export function ContinueWatchingRow({
  items,
  pairing,
  onResume,
  onPlayOnTv,
}: ContinueWatchingRowProps) {
  if (items.length === 0) {
    return null
  }

  return (
    <View style={styles.block}>
      <Text style={styles.heading} accessibilityRole="header">
        Continue watching
      </Text>
      <FlatList
        horizontal
        data={items}
        keyExtractor={(item) => item.mediaId}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        renderItem={({ item }) => (
          <ContinueWatchingCard
            item={item}
            pairing={pairing}
            onPress={() => { onResume(item.mediaId, item.mediaKind, continueWatchingCardTitle(item)); }
            }
            onPlayOnTv={() => { onPlayOnTv(item.mediaId, item.mediaKind); }}
          />
        )}
      />
    </View>
  )
}

function ContinueWatchingCard({
  item,
  pairing,
  onPress,
  onPlayOnTv,
}: {
  item: ContinueWatchingItemDto
  pairing: Exclude<PairingState, null>
  onPress: () => void
  onPlayOnTv: () => void
}) {
  const label = continueWatchingCardTitle(item)
  const fraction =
    item.positionMs === undefined || item.progressMode === 'opened'
      ? null
      : progressFraction(item.positionMs, item.durationMs)

  return (
    <Pressable
      style={styles.card}
      onPress={onPress}
      onLongPress={onPlayOnTv}
      accessibilityRole="button"
    >
      <PosterTile title={label} posterUrl={item.posterUrl} pairing={pairing} />
      <Text style={styles.cardTitle} numberOfLines={2}>
        {label}
      </Text>
      {fraction !== null ? (
        <View style={styles.progressTrack} accessibilityRole="progressbar">
          <View style={[styles.progressFill, { width: `${fraction * 100}%` }]} />
        </View>
      ) : null}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  block: {
    marginBottom: spacing.lg,
  },
  heading: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    fontWeight: '600',
    color: colors.text,
    marginBottom: spacing.sm,
  },
  row: {
    gap: spacing.md,
    paddingRight: spacing.lg,
  },
  card: {
    width: 132,
  },
  cardTitle: {
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    color: colors.text,
    marginTop: spacing.xs,
  },
  progressTrack: {
    marginTop: spacing.xs,
    height: 3,
    borderRadius: radius.full,
    backgroundColor: colors.border,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: colors.accent,
    borderRadius: radius.full,
  },
})
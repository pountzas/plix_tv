import { FlatList, Pressable, StyleSheet, Text } from 'react-native'
import type { ShowDto } from '../api/types'
import type { PairingState } from '../pairing/pairingStore'
import { colors, fonts, spacing, typography } from '../theme/tokens'
import { showSeasonCountLabel } from './libraryRows'
import { PosterTile } from './MoviesGrid'

type ShowsGridProps = {
  heading: string
  shows: ShowDto[]
  pairing: Exclude<PairingState, null>
  onOpenShow: (showId: string) => void
}

export function ShowsGrid({
  heading,
  shows,
  pairing,
  onOpenShow,
}: ShowsGridProps) {
  return (
    <FlatList
      data={shows}
      keyExtractor={(item) => item.id}
      numColumns={3}
      scrollEnabled={false}
      columnWrapperStyle={styles.columnWrap}
      ListHeaderComponent={
        <Text style={styles.heading} accessibilityRole="header">
          {heading}
        </Text>
      }
      renderItem={({ item }) => {
        const seasonLabel = showSeasonCountLabel(item.seasonCount)
        return (
          <Pressable
            style={styles.cell}
            onPress={() => { onOpenShow(item.id); }}
            accessibilityRole="button"
          >
            <PosterTile
              title={item.title}
              posterUrl={item.posterUrl}
              pairing={pairing}
            />
            <Text style={styles.title} numberOfLines={2}>
              {item.title}
            </Text>
            {seasonLabel !== '' ? (
              <Text style={styles.subtitle}>{seasonLabel}</Text>
            ) : null}
          </Pressable>
        )
      }}
      ListEmptyComponent={<Text style={styles.empty}>No shows yet</Text>}
    />
  )
}

const styles = StyleSheet.create({
  columnWrap: {
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  heading: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    fontWeight: '600',
    color: colors.textMuted,
    marginBottom: spacing.md,
  },
  cell: {
    flex: 1,
    maxWidth: '33.333%',
    marginBottom: spacing.md,
  },
  title: {
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    color: colors.text,
    marginTop: spacing.xs,
  },
  subtitle: {
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    color: colors.textMuted,
  },
  empty: {
    color: colors.textMuted,
    marginBottom: spacing.lg,
  },
})
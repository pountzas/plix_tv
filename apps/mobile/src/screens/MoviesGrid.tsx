import { FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native'
import type { MediaKindDto, MovieDto } from '../api/types'
import type { PairingState } from '../pairing/pairingStore'
import { colors, fonts, radius, spacing, typography } from '../theme/tokens'
import { moviePosterSource, posterInitials } from './libraryRows'

type MoviesGridProps = {
  heading: string
  movies: MovieDto[]
  pairing: Exclude<PairingState, null>
  onOpenMovie: (movieId: string, title: string) => void
  onPlayOnTv: (mediaId: string, mediaKind: MediaKindDto) => void
}

export function MoviesGrid({
  heading,
  movies,
  pairing,
  onOpenMovie,
  onPlayOnTv,
}: MoviesGridProps) {
  return (
    <FlatList
    data={movies}
    keyExtractor={(item) => item.id}
    numColumns={3}
    scrollEnabled={false}
    columnWrapperStyle={styles.columnWrap}
    ListHeaderComponent={
      <Text style={styles.heading} accessibilityRole="header">
        {heading}
      </Text>
    }
    renderItem={({ item }) => (
      <Pressable
        style={styles.cell}
        onPress={() => onOpenMovie(item.id, item.title)}
        onLongPress={() => onPlayOnTv(item.id, 'movie')}
        accessibilityRole="button"
      >
        <PosterTile
          title={item.title}
          posterUrl={item.posterUrl}
          pairing={pairing}
          onLongPress={() => onPlayOnTv(item.id, 'movie')}
        />
        <Text style={styles.title} numberOfLines={2}>
          {item.title}
        </Text>
        {item.year !== null ? (
          <Text style={styles.subtitle}>{item.year}</Text>
        ) : null}
      </Pressable>
    )}
      ListEmptyComponent={<Text style={styles.empty}>No movies yet</Text>}
    />
  )
}

export function PosterTile({
  title,
  posterUrl,
  pairing,
  onLongPress,
}: {
  title: string
  posterUrl?: string | null
  pairing: Exclude<PairingState, null>
  onLongPress?: () => void
}) {
  const source = moviePosterSource({ posterUrl }, pairing)
  if (source === null) {
    return (
      <Pressable
        onLongPress={onLongPress}
        accessibilityRole="image"
        accessibilityLabel={title}
      >
        <View style={styles.posterPlaceholder}>
          <Text style={styles.initials}>{posterInitials(title)}</Text>
        </View>
      </Pressable>
    )
  }
  return (
    <Pressable
      onLongPress={onLongPress}
      accessibilityRole="image"
      accessibilityLabel={title}
    >
      <Image source={source} style={styles.poster} />
    </Pressable>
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
  poster: {
    width: '100%',
    aspectRatio: 2 / 3,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
  },
  posterPlaceholder: {
    width: '100%',
    aspectRatio: 2 / 3,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  initials: {
    fontFamily: fonts.sans,
    fontSize: typography.size.title,
    fontWeight: '700',
    color: colors.accent,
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
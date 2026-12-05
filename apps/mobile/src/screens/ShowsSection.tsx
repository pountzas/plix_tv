import { ActivityIndicator, Button, Image, Pressable, StyleSheet, Text, View } from 'react-native'
import type { EpisodeDto, ShowDto } from '../api/types'
import { colors, fonts, radius, spacing, typography } from '../theme/tokens'
import { moviePosterSource, seasonSections } from './libraryRows'

type ShowsSectionProps = {
  heading: string
  shows: ShowDto[]
  pairing: { baseUrl: string; token: string }
  openShowId: string | null
  episodes: EpisodeDto[]
  episodesPending: boolean
  episodesError: string | null
  selectedEpisodeId: string | null
  onOpenShow: (showId: string) => void
  onSelectEpisode: (episodeId: string) => void
  onPlayEpisode: (episodeId: string, title: string) => void
}

export function ShowsSection({
  heading,
  shows,
  pairing,
  openShowId,
  episodes,
  episodesPending,
  episodesError,
  selectedEpisodeId,
  onOpenShow,
  onSelectEpisode,
  onPlayEpisode,
}: ShowsSectionProps) {
  return (
    <View>
      <Text style={styles.title}>{heading}</Text>
      {shows.map((show) => {
        const poster = moviePosterSource(show, pairing)
        const open = show.id === openShowId
        return (
          <View key={show.id}>
            <Pressable
              style={styles.row}
              onPress={() => { onOpenShow(show.id); }}
              accessibilityRole="button"
            >
              {poster === null ? null : (
                <Image source={poster} style={styles.poster} accessibilityLabel={show.title} />
              )}
              <Text style={styles.rowTitle}>{show.title}</Text>
              <Text style={styles.hint}>{open ? 'Hide episodes' : 'Episodes'}</Text>
            </Pressable>
            {open ? (
              <EpisodeList
                episodes={episodes}
                pending={episodesPending}
                error={episodesError}
                selectedEpisodeId={selectedEpisodeId}
                onSelectEpisode={onSelectEpisode}
                onPlayEpisode={onPlayEpisode}
              />
            ) : null}
          </View>
        )
      })}
    </View>
  )
}

function EpisodeList({
  episodes,
  pending,
  error,
  selectedEpisodeId,
  onSelectEpisode,
  onPlayEpisode,
}: {
  episodes: EpisodeDto[]
  pending: boolean
  error: string | null
  selectedEpisodeId: string | null
  onSelectEpisode: (episodeId: string) => void
  onPlayEpisode: (episodeId: string, title: string) => void
}) {
  if (pending) {
    return <ActivityIndicator color={colors.accent} />
  }
  if (error !== null) {
    return <Text style={styles.error}>{error}</Text>
  }
  const seasons = seasonSections(episodes)
  if (seasons.length === 0) {
    return <Text style={styles.empty}>No episodes yet</Text>
  }
  return (
    <View>
      {seasons.map((season) => (
        <View key={season.seasonNumber}>
          <Text style={styles.season}>{season.heading}</Text>
          {season.episodes.map((episode) => (
            <Pressable
              key={episode.mediaId}
              style={[
                styles.row,
                episode.mediaId === selectedEpisodeId ? styles.rowSelected : null,
              ]}
              onPress={() => { onSelectEpisode(episode.mediaId); }}
              accessibilityRole="button"
            >
              <Text style={styles.rowTitle}>{episode.label}</Text>
              <Button
                title="Play"
                onPress={() => { onPlayEpisode(episode.mediaId, episode.label); }}
              />
            </Pressable>
          ))}
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  title: {
    fontFamily: fonts.sans,
    fontSize: typography.size.title,
    fontWeight: '600',
    marginBottom: spacing.md,
    marginTop: spacing.lg,
    color: colors.text,
  },
  season: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    fontWeight: '600',
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
    color: colors.text,
  },
  row: {
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowSelected: {
    backgroundColor: colors.surfaceRaised,
  },
  rowTitle: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    marginBottom: spacing.sm,
    color: colors.text,
  },
  poster: {
    width: 72,
    height: 108,
    marginBottom: spacing.sm,
    borderRadius: radius.sm,
  },
  hint: {
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    color: colors.textMuted,
  },
  empty: {
    marginTop: spacing.sm,
    color: colors.textMuted,
  },
  error: {
    color: colors.danger,
    marginBottom: spacing.sm,
  },
})
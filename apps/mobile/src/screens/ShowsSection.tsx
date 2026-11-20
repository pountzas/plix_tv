import { ActivityIndicator, Button, Image, Pressable, StyleSheet, Text, View } from 'react-native'
import type { EpisodeDto, ShowDto } from '../api/types'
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
              onPress={() => onOpenShow(show.id)}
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
    return <ActivityIndicator />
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
              style={[styles.row, episode.mediaId === selectedEpisodeId ? styles.rowSelected : null]}
              onPress={() => onSelectEpisode(episode.mediaId)}
              accessibilityRole="button"
            >
              <Text style={styles.rowTitle}>{episode.label}</Text>
              <Button
                title="Play"
                onPress={() => onPlayEpisode(episode.mediaId, episode.label)}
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
    fontSize: 22,
    fontWeight: '600',
    marginBottom: 12,
    marginTop: 16,
  },
  season: {
    fontSize: 18,
    fontWeight: '600',
    marginTop: 8,
    marginBottom: 4,
  },
  row: {
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#ddd',
  },
  rowSelected: {
    backgroundColor: '#f3f3f3',
  },
  rowTitle: {
    fontSize: 16,
    marginBottom: 8,
  },
  poster: {
    width: 72,
    height: 108,
    marginBottom: 8,
  },
  hint: {
    color: '#666',
  },
  empty: {
    marginTop: 8,
    color: '#666',
  },
  error: {
    color: '#b00020',
    marginBottom: 8,
  },
})

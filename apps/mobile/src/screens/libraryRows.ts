import type { EpisodeDto, MovieDto, ShowDto, TrackDto } from '../api/types'

export type EpisodePlayRow = {
  seasonNumber: number
  mediaId: string
  mediaKind: 'episode'
  label: string
}

function episodeLabel(episode: EpisodeDto): string {
  const code = `S${episode.seasonNumber} E${episode.episodeNumber}`
  const title = episode.title?.trim() ?? ''
  if (title === '') {
    return code
  }
  return `${code} ${title}`
}

export function episodePlayRows(episodes: EpisodeDto[]): EpisodePlayRow[] {
  return episodes.map((episode) => ({
    seasonNumber: episode.seasonNumber,
    mediaId: episode.id,
    mediaKind: 'episode',
    label: episodeLabel(episode),
  }))
}

export function moviePosterSource(
  movie: Pick<MovieDto, 'posterUrl'>,
  pairing: { baseUrl: string; token: string },
): { uri: string; headers: { Authorization: string } } | null {
  if (typeof movie.posterUrl !== 'string') {
    return null
  }
  const base = pairing.baseUrl.replace(/\/$/, '')
  const path = movie.posterUrl.startsWith('/') ? movie.posterUrl : `/${movie.posterUrl}`
  return { uri: `${base}${path}`, headers: { Authorization: `Bearer ${pairing.token}` } }
}

export type SeasonSection = {
  seasonNumber: number
  heading: string
  episodes: EpisodePlayRow[]
}

export function seasonSections(episodes: EpisodeDto[]): SeasonSection[] {
  const sections: SeasonSection[] = []
  for (const row of episodePlayRows(episodes)) {
    const current = sections[sections.length - 1]
    if (current === undefined || current.seasonNumber !== row.seasonNumber) {
      sections.push({
        seasonNumber: row.seasonNumber,
        heading: `Season ${row.seasonNumber}`,
        episodes: [row],
      })
      continue
    }
    current.episodes.push(row)
  }
  return sections
}

export function showsSection(
  shows: ShowDto[],
): { heading: 'Shows'; shows: ShowDto[] } | null {
  if (shows.length === 0) {
    return null
  }
  return { heading: 'Shows', shows }
}

export function musicSection(
  tracks: TrackDto[],
): { heading: 'Music'; titles: string[]; playIds: string[] } | null {
  if (tracks.length === 0) {
    return null
  }
  return {
    heading: 'Music',
    titles: tracks.map((track) => track.title),
    playIds: tracks.map((track) => track.id),
  }
}

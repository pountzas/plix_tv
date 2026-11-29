import type {
  ContinueWatchingItemDto,
  EpisodeDto,
  MovieDto,
  ShowDto,
  TrackDto,
} from '../api/types'

export type LibraryTab = 'movies' | 'shows'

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

function compareTitleAz(a: string, b: string): number {
  return a.localeCompare(b, undefined, { sensitivity: 'base' })
}

export function sortMoviesAz(movies: MovieDto[]): MovieDto[] {
  return [...movies].sort((a, b) => compareTitleAz(a.title, b.title))
}

export function sortShowsAz(shows: ShowDto[]): ShowDto[] {
  return [...shows].sort((a, b) => compareTitleAz(a.title, b.title))
}

export function moviesGridHeading(count: number): string {
  return `All movies · ${count} · A–Z`
}

export function showsGridHeading(count: number): string {
  return `All shows · ${count} · A–Z`
}

export function showSeasonCountLabel(seasonCount: number | undefined): string {
  if (seasonCount === undefined) {
    return ''
  }
  if (seasonCount === 1) {
    return '1 season'
  }
  return `${seasonCount} seasons`
}

export function progressFraction(
  positionMs: number,
  durationMs: number | null | undefined,
): number | null {
  if (durationMs === null || durationMs === undefined || durationMs <= 0) {
    return null
  }
  const raw = positionMs / durationMs
  if (raw < 0) {
    return 0
  }
  if (raw > 1) {
    return 1
  }
  return raw
}

export function posterInitials(title: string): string {
  const trimmed = title.trim()
  if (trimmed === '') {
    return ''
  }
  const words = trimmed.split(/\s+/).filter((part) => part.length > 0)
  if (words.length >= 2) {
    return (words[0]!.charAt(0) + words[1]!.charAt(0)).toUpperCase()
  }
  return words[0]!.slice(0, 2).toUpperCase()
}

export function libraryScreenInitialTab(
  initialOpenShowId: string | undefined,
): LibraryTab {
  return initialOpenShowId !== undefined ? 'shows' : 'movies'
}

export function libraryScreenInitialOpenShowId(
  initialOpenShowId: string | undefined,
): string | null {
  return initialOpenShowId ?? null
}

export function continueWatchingCardTitle(item: ContinueWatchingItemDto): string {
  if (item.mediaKind === 'episode' && item.showTitle !== undefined) {
    const code =
      item.seasonNumber !== undefined && item.episodeNumber !== undefined
        ? `S${item.seasonNumber} E${item.episodeNumber}`
        : item.title
    return `${item.showTitle} · ${code}`
  }
  return item.title
}

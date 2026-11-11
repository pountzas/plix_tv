import type { MovieDto, TrackDto } from '../api/types'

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

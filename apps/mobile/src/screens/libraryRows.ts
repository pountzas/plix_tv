import type { MovieDto, TrackDto } from '../api/types'

export function moviePosterSource(
  movie: Pick<MovieDto, 'posterUrl'>,
): { uri: string } | null {
  if (typeof movie.posterUrl !== 'string') {
    return null
  }
  return { uri: movie.posterUrl }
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

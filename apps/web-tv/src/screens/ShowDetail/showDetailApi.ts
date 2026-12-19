export function showDetailApiPath(showId: string): string {
  return `/api/shows/${encodeURIComponent(showId)}`
}

export function showEpisodesApiPath(showId: string): string {
  return `/api/shows/${encodeURIComponent(showId)}/episodes`
}

export function progressApiPath(mediaId: string): string {
  return `/api/progress/${encodeURIComponent(mediaId)}`
}
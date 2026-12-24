import type { PlixApiClient } from '@plix/api'

export async function loadHomeLibraryData(client: PlixApiClient) {
  const [movies, shows, continueWatching] = await Promise.all([
    client.listMovies(),
    client.listShows(),
    client.listContinueWatching(),
  ])
  return { movies, shows, continueWatching }
}
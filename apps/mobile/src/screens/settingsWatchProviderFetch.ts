import type { PlixClient, WatchProviderDto } from '../api/types'
import { filterAllowedProviders } from './watchOn'

export async function fetchSettingsWatchProviders(
  client: PlixClient,
  region: string,
): Promise<WatchProviderDto[]> {
  let movies
  try {
    movies = await client.listMovies()
  } catch {
    return []
  }
  if (movies.length === 0) {
    return []
  }
  const probe = movies[0]
  try {
    const dto = await client.getMovieWatchProviders(probe.id, region)
    return filterAllowedProviders(dto.providers)
  } catch {
    return []
  }
}
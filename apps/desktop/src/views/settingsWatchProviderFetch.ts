import type { PlixClient, WatchProviderDto } from '../api/types'
import { filterAllowedWatchProviders } from './watchOnProviders'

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
  const probe = movies.at(0)
  if (probe == null) {
    return []
  }
  try {
    const dto = await client.getMovieWatchProviders(probe.id, region)
    return filterAllowedWatchProviders(dto.providers)
  } catch {
    return []
  }
}
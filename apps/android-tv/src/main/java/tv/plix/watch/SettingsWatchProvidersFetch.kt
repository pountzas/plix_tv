package tv.plix.watch

import kotlinx.coroutines.CancellationException
import tv.plix.api.PlixApi
import tv.plix.api.WatchProviderDto

private val ALLOWED_MONETIZATION = setOf("flatrate", "ads", "free")

fun filterAllowedWatchProviders(providers: List<WatchProviderDto>): List<WatchProviderDto> =
  providers.filter { provider -> ALLOWED_MONETIZATION.contains(provider.monetization) }

suspend fun fetchSettingsWatchProviders(
  api: PlixApi,
  region: String,
): List<WatchProviderDto> {
  val movies =
    try {
      api.listMovies()
    } catch (cancelled: CancellationException) {
      throw cancelled
    } catch (_: Exception) {
      return emptyList()
    }
  val probe = movies.firstOrNull() ?: return emptyList()
  return try {
    val dto = api.getMovieWatchProviders(probe.id, region = region)
    filterAllowedWatchProviders(dto.providers)
  } catch (cancelled: CancellationException) {
    throw cancelled
  } catch (_: Exception) {
    emptyList()
  }
}
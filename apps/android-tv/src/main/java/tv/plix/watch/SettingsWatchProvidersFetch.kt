package tv.plix.watch

import kotlinx.coroutines.CancellationException
import tv.plix.api.PlixApi
import tv.plix.api.WatchProviderDto

private val ALLOWED_MONETIZATION = setOf("flatrate", "ads", "free")

fun filterAllowedWatchProviders(providers: List<WatchProviderDto>): List<WatchProviderDto> =
  providers.filter { provider -> ALLOWED_MONETIZATION.contains(provider.monetization) }

data class SettingsWatchProvidersProbeResult(
  val providers: List<WatchProviderDto>,
  val cacheable: Boolean,
)

/**
 * Settings checklist provider list via a **first-title probe**: [PlixApi.listMovies], then
 * [PlixApi.getMovieWatchProviders] for the first movie in that list and the requested region.
 */
suspend fun probeSettingsWatchProviders(
  api: PlixApi,
  region: String,
): SettingsWatchProvidersProbeResult {
  val movies =
    try {
      api.listMovies()
    } catch (cancelled: CancellationException) {
      throw cancelled
    } catch (_: Exception) {
      return SettingsWatchProvidersProbeResult(providers = emptyList(), cacheable = false)
    }
  val probe = movies.firstOrNull()
  if (probe == null) {
    return SettingsWatchProvidersProbeResult(providers = emptyList(), cacheable = false)
  }
  return try {
    val dto = api.getMovieWatchProviders(probe.id, region = region)
    SettingsWatchProvidersProbeResult(
      providers = filterAllowedWatchProviders(dto.providers),
      cacheable = true,
    )
  } catch (cancelled: CancellationException) {
    throw cancelled
  } catch (_: Exception) {
    SettingsWatchProvidersProbeResult(providers = emptyList(), cacheable = false)
  }
}

suspend fun fetchSettingsWatchProviders(
  api: PlixApi,
  region: String,
): List<WatchProviderDto> = probeSettingsWatchProviders(api, region).providers
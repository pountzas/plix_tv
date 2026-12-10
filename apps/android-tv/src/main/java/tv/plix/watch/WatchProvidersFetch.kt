package tv.plix.watch

import kotlinx.coroutines.CancellationException
import tv.plix.api.WatchProvidersDto

suspend fun fetchWatchProvidersOrNull(
  load: suspend () -> WatchProvidersDto,
): WatchProvidersDto? =
  try {
    load()
  } catch (cancelled: CancellationException) {
    throw cancelled
  } catch (_: Exception) {
    null
  }
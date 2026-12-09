package tv.plix.watch

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlinx.coroutines.test.runTest
import tv.plix.api.MovieDto
import tv.plix.api.PairingComplete
import tv.plix.api.WatchProviderDto
import tv.plix.api.WatchProvidersDto
import tv.plix.pairing.FakePlixApi

class SettingsWatchProvidersFetchTest {
  @Test
  fun fetchSettingsWatchProviders_returnsAllowedFromFirstMovie() = runTest {
    val api =
      FakePlixApi(
        response = PairingComplete(deviceId = "tv", token = "tok", certSha256 = "abc"),
        movies =
          listOf(
            MovieDto(id = "m-1", title = "Heat", year = 1995, libraryId = "lib"),
          ),
      )
    api.movieWatchProvidersResponse =
      WatchProvidersDto(
        region = "GR",
        providers =
          listOf(
            WatchProviderDto(
              providerId = 8,
              name = "Netflix",
              monetization = "flatrate",
              displayPriority = 1,
            ),
            WatchProviderDto(
              providerId = 2,
              name = "Apple TV",
              monetization = "rent",
              displayPriority = 0,
            ),
          ),
      )
    val providers = fetchSettingsWatchProviders(api, "GR")
    assertEquals(listOf(8), providers.map { it.providerId })
  }

  @Test
  fun probeSettingsWatchProviders_notCacheableWhenWatchProvidersFails() = runTest {
    val api =
      FakePlixApi(
        response = PairingComplete(deviceId = "tv", token = "tok", certSha256 = "abc"),
        movies =
          listOf(
            MovieDto(id = "m-1", title = "Heat", year = 1995, libraryId = "lib"),
          ),
      )
    api.watchProvidersFailure = IllegalStateException("offline")
    val probe = probeSettingsWatchProviders(api, "GR")
    kotlin.test.assertFalse(probe.cacheable)
    assertEquals(emptyList(), probe.providers)
  }

  @Test
  fun probeSettingsWatchProviders_notCacheableWhenLibraryEmpty() = runTest {
    val api =
      FakePlixApi(
        response = PairingComplete(deviceId = "tv", token = "tok", certSha256 = "abc"),
        movies = emptyList(),
      )
    val probe = probeSettingsWatchProviders(api, "GR")
    kotlin.test.assertFalse(probe.cacheable)
    assertEquals(emptyList(), probe.providers)
  }
}
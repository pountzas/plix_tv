package tv.plix.pairing

import java.io.IOException
import kotlin.test.Test
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlinx.coroutines.test.runTest
import tv.plix.api.MovieDetailDto
import tv.plix.api.PairingComplete
import tv.plix.watch.fetchWatchProvidersOrNull

class FakePlixApiWatchProvidersTest {
  @Test
  fun movieDetailCanLoadWhenWatchProvidersThrow() = runTest {
    val api =
      FakePlixApi(
        response = PairingComplete("dev", "tok", "a".repeat(64)),
        movieDetails =
          mapOf(
            "movie-1" to
              MovieDetailDto(
                id = "movie-1",
                title = "Heat",
                libraryId = "lib",
                fileName = "heat.mkv",
              ),
          ),
      )
    api.watchProvidersFailure = IOException("providers down")

    val detail = api.getMovie("movie-1")
    val providers =
      fetchWatchProvidersOrNull {
        api.getMovieWatchProviders("movie-1", region = "GR")
      }

    assertNotNull(detail)
    assertNull(providers)
  }
}
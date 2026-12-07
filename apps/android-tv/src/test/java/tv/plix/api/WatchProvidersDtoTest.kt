package tv.plix.api

import kotlin.test.Test
import kotlin.test.assertEquals

class WatchProvidersDtoTest {
  @Test
  fun decodeWatchProviders_mapsProviderList() {
    val dto =
      decodeWatchProviders(
        """
        {
          "region": "GR",
          "tmdbWatchUrl": "https://www.themoviedb.org/movie/949-watch?locale=GR",
          "justwatchUrl": "https://www.justwatch.com/gr/movie/heat",
          "providers": [
            {
              "providerId": 8,
              "name": "Netflix",
              "monetization": "flatrate",
              "displayPriority": 1,
              "logoUrl": "/images/watch-provider:8"
            }
          ]
        }
        """.trimIndent(),
      )

    assertEquals("GR", dto.region)
    assertEquals(1, dto.providers.size)
    assertEquals("Netflix", dto.providers.single().name)
    assertEquals(8, dto.providers.single().providerId)
  }
}
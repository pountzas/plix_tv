package tv.plix.api

import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlinx.coroutines.test.runTest
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import tv.plix.capabilities.TvCapabilities
import tv.plix.pairing.FakeTokenStore
import tv.plix.pairing.StoredDevice

class OkHttpPlixApiWatchProvidersTest {
  private lateinit var server: MockWebServer
  private lateinit var api: OkHttpPlixApi

  @BeforeTest
  fun setUp() {
    server = MockWebServer()
    server.start()
    val tokenStore = FakeTokenStore()
    tokenStore.save(
      StoredDevice(
        baseUrl = "http://localhost",
        token = "secret-token",
        deviceId = "dev1",
        certSha256 = "a".repeat(64),
      ),
    )
    api =
      OkHttpPlixApi(
        baseUrl = server.url("/").toString().trimEnd('/'),
        tokenStore = tokenStore,
        capabilities = { TvCapabilities.report { true } },
      )
  }

  @AfterTest
  fun tearDown() {
    server.shutdown()
  }

  @Test
  fun getMovieWatchProviders_passesRegionAndDecodes() = runTest {
    server.enqueue(
      MockResponse()
        .setResponseCode(200)
        .setBody(
          """{"region":"GR","providers":[{"providerId":8,"name":"Netflix","monetization":"flatrate","displayPriority":1}]}""",
        ),
    )

    val dto = api.getMovieWatchProviders("movie-heat", region = "GR")

    assertEquals("GR", dto.region)
    assertEquals("Netflix", dto.providers.single().name)
    val recorded = server.takeRequest()
    assertEquals("GET", recorded.method)
    assertEquals("/api/movies/movie-heat/watch-providers?region=GR", recorded.path)
    assertEquals("Bearer secret-token", recorded.getHeader("Authorization"))
  }

  @Test
  fun getShowWatchProviders_hitsShowEndpoint() = runTest {
    server.enqueue(
      MockResponse()
        .setResponseCode(200)
        .setBody("""{"region":"GR","providers":[]}"""),
    )

    api.getShowWatchProviders("show-bear", region = "de")

    val recorded = server.takeRequest()
    assertEquals("/api/shows/show-bear/watch-providers?region=DE", recorded.path)
  }
}
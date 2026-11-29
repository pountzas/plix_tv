package tv.plix.api

import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlinx.coroutines.test.runTest
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import tv.plix.capabilities.TvCapabilities
import tv.plix.pairing.FakeTokenStore
import tv.plix.pairing.StoredDevice

class OkHttpPlixApiNextEpisodeTest {
    private lateinit var server: MockWebServer
    private lateinit var tokenStore: FakeTokenStore
    private lateinit var api: OkHttpPlixApi

    @BeforeTest
    fun setUp() {
        server = MockWebServer()
        server.start()
        tokenStore = FakeTokenStore()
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
    fun getNextEpisode_decodesSuccessor() = runTest {
        server.enqueue(
            MockResponse()
                .setResponseCode(200)
                .setBody("""{"id":"ep-5","seasonNumber":1,"episodeNumber":5,"title":"Pop"}"""),
        )

        val next = api.getNextEpisode("ep-4")

        assertEquals(5, next?.episodeNumber)
        assertEquals("Pop", next?.title)
        val recorded = server.takeRequest()
        assertEquals("GET", recorded.method)
        assertEquals("/api/episodes/ep-4/next", recorded.path)
        assertEquals("Bearer secret-token", recorded.getHeader("Authorization"))
    }

    @Test
    fun getNextEpisode_returnsNullOn204() = runTest {
        server.enqueue(MockResponse().setResponseCode(204))

        val next = api.getNextEpisode("finale-id")

        assertNull(next)
    }
}
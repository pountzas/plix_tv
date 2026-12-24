package tv.plix.api

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlinx.coroutines.test.runTest
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import tv.plix.capabilities.ReportedCapabilities
import tv.plix.pairing.StoredDevice
import tv.plix.pairing.TokenStore

class OkHttpPlixApiGreekFreeTvTest {
    @Test
    fun putProgress_sendsOpenedPayload() = runTest {
        val server = MockWebServer()
        server.start()
        val tokenStore = greekFreeTvTokenStore(server)
        server.enqueue(MockResponse().setResponseCode(204))
        val api = greekFreeTvApi(server, tokenStore)
        api.putProgress("gftv-1", ProgressWriteDto(opened = true))
        val recorded = server.takeRequest()
        assertEquals("PUT", recorded.method)
        assertEquals("/api/progress/gftv-1", recorded.path)
        assertEquals(true, recorded.body.readUtf8().contains("\"opened\":true"))
        server.shutdown()
    }

    @Test
    fun listGreekFreeTvChannels_passesRegionQuery() = runTest {
        val server = MockWebServer()
        server.start()
        val tokenStore = greekFreeTvTokenStore(server)
        server.enqueue(MockResponse().setBody("[]").addHeader("Content-Type", "application/json"))
        val api = greekFreeTvApi(server, tokenStore)
        api.listGreekFreeTvChannels(" de ")
        val recorded = server.takeRequest()
        assertEquals("GET", recorded.method)
        assertEquals("/api/greek-free-tv/channels?region=DE", recorded.path)
        server.shutdown()
    }

    @Test
    fun getGreekFreeTvPlayerSelectorConfig_hitsEndpoint() = runTest {
        val server = MockWebServer()
        server.start()
        val tokenStore = greekFreeTvTokenStore(server)
        server.enqueue(
            MockResponse()
                .setBody("""{"version":1,"channels":{}}""")
                .addHeader("Content-Type", "application/json"),
        )
        val api = greekFreeTvApi(server, tokenStore)
        api.getGreekFreeTvPlayerSelectorConfig()
        val recorded = server.takeRequest()
        assertEquals("GET", recorded.method)
        assertEquals("/api/greek-free-tv/player-selector-config", recorded.path)
        server.shutdown()
    }

    @Test
    fun putProgress_sendsWatchedPayload() = runTest {
        val server = MockWebServer()
        server.start()
        val tokenStore = greekFreeTvTokenStore(server)
        server.enqueue(MockResponse().setResponseCode(204))
        val api = greekFreeTvApi(server, tokenStore)
        api.putProgress("gftv-9", ProgressWriteDto(watched = true))
        val recorded = server.takeRequest()
        assertEquals("PUT", recorded.method)
        assertEquals("/api/progress/gftv-9", recorded.path)
        assertEquals(true, recorded.body.readUtf8().contains("\"watched\":true"))
        server.shutdown()
    }

    private fun greekFreeTvTokenStore(server: MockWebServer): TokenStore =
        object : TokenStore {
            override fun read(): StoredDevice? =
                StoredDevice(
                    baseUrl = server.url("/").toString().trimEnd('/'),
                    token = "secret-token",
                    deviceId = "dev1",
                    certSha256 = "a".repeat(64),
                )

            override fun save(device: StoredDevice) {}

            override fun clear() {}
        }

    private fun greekFreeTvApi(server: MockWebServer, tokenStore: TokenStore): OkHttpPlixApi =
        OkHttpPlixApi(
            baseUrl = server.url("/").toString().trimEnd('/'),
            tokenStore = tokenStore,
            capabilities = { ReportedCapabilities(emptyList(), emptyList(), emptyList()) },
        )
}
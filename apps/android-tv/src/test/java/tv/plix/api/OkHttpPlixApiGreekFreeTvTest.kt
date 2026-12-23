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
        val tokenStore =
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
        server.enqueue(MockResponse().setResponseCode(204))
        val api =
            OkHttpPlixApi(
                baseUrl = server.url("/").toString().trimEnd('/'),
                tokenStore = tokenStore,
                capabilities = { ReportedCapabilities(emptyList(), emptyList(), emptyList()) },
            )
        api.putProgress("gftv-1", ProgressWriteDto(opened = true))
        val recorded = server.takeRequest()
        assertEquals("PUT", recorded.method)
        assertEquals("/api/progress/gftv-1", recorded.path)
        assertEquals(true, recorded.body.readUtf8().contains("\"opened\":true"))
        server.shutdown()
    }
}
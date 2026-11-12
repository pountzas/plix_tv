package tv.plix.api

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlinx.coroutines.test.runTest
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Protocol
import okhttp3.Response
import okhttp3.ResponseBody.Companion.toResponseBody
import tv.plix.capabilities.TvCapabilities
import tv.plix.pairing.FakeTokenStore

class PlixClientsTest {
    @Test
    fun applyDiscoveredUrl_sendsPairingAndEventsToThatHost() = runTest {
        val requested = mutableListOf<String>()
        val tokenStore = FakeTokenStore()
        val clients =
            PlixClients(
                initialBaseUrl = "http://10.0.2.2:32400",
                tokenStore = tokenStore,
                capabilities = { TvCapabilities.report { true } },
                httpClient = recordingClient(requested),
            )

        clients.applyServerUrl("http://192.168.1.20:32400")
        clients.pairing.pair("123456")

        assertEquals(
            listOf(
                "http://192.168.1.20:32400/api/pairing/complete",
                "http://192.168.1.20:32400/api/devices/dev-1/capabilities",
            ),
            requested,
        )
        assertEquals("http://192.168.1.20:32400", tokenStore.read()?.baseUrl)
        assertEquals(
            "http://192.168.1.20:32400/api/devices/dev-1/events",
            clients.events.eventsUrl("dev-1"),
        )
    }

    @Test
    fun manualUrl_replacesDiscoveredHostForPairingAndEvents() = runTest {
        val requested = mutableListOf<String>()
        val tokenStore = FakeTokenStore()
        val clients =
            PlixClients(
                initialBaseUrl = "http://10.0.2.2:32400",
                tokenStore = tokenStore,
                capabilities = { TvCapabilities.report { true } },
                httpClient = recordingClient(requested),
            )

        clients.applyServerUrl("http://192.168.1.20:32400")
        clients.applyServerUrl("http://192.168.1.50:32400")
        clients.pairing.pair("654321")

        assertEquals(
            listOf(
                "http://192.168.1.50:32400/api/pairing/complete",
                "http://192.168.1.50:32400/api/devices/dev-1/capabilities",
            ),
            requested,
        )
        assertEquals("http://192.168.1.50:32400", tokenStore.read()?.baseUrl)
        assertEquals(
            "http://192.168.1.50:32400/api/devices/dev-1/events",
            clients.events.eventsUrl("dev-1"),
        )
    }

    @Test
    fun applyServerUrl_addsSchemeAndStripsTrailingSlash() = runTest {
        val requested = mutableListOf<String>()
        val tokenStore = FakeTokenStore()
        val clients =
            PlixClients(
                initialBaseUrl = "http://10.0.2.2:32400",
                tokenStore = tokenStore,
                capabilities = { TvCapabilities.report { true } },
                httpClient = recordingClient(requested),
            )

        clients.applyServerUrl("192.168.1.20:32400/")
        clients.pairing.pair("123456")

        assertEquals("http://192.168.1.20:32400", clients.baseUrl)
        assertEquals(
            listOf(
                "http://192.168.1.20:32400/api/pairing/complete",
                "http://192.168.1.20:32400/api/devices/dev-1/capabilities",
            ),
            requested,
        )
        assertEquals("http://192.168.1.20:32400", tokenStore.read()?.baseUrl)
    }

    private fun recordingClient(requested: MutableList<String>): OkHttpClient =
        OkHttpClient.Builder()
            .addInterceptor { chain ->
                val request = chain.request()
                requested += request.url.toString()
                Response.Builder()
                    .request(request)
                    .protocol(Protocol.HTTP_1_1)
                    .code(200)
                    .message("OK")
                    .body(
                        """{"deviceId":"dev-1","token":"tok"}"""
                            .toResponseBody("application/json".toMediaType()),
                    )
                    .build()
            }
            .build()
}

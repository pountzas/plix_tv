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

private const val TEST_CERT = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"

class PlixClientsTest {
    @Test
    fun applyDiscoveredUrl_sendsPairingAndEventsToThatHost() = runTest {
        val requested = mutableListOf<String>()
        val tokenStore = FakeTokenStore()
        val clients =
            PlixClients(
                initialBaseUrl = "https://10.0.2.2:32400",
                tokenStore = tokenStore,
                capabilities = { TvCapabilities.report { true } },
                httpClientFactory = { _, _ -> recordingClient(requested) },
            )

        clients.applyServerUrl("https://192.168.1.20:32400")
        clients.pairing.pair(pin = "123456", deviceName = "TV")

        assertEquals(
            listOf(
                "https://192.168.1.20:32400/api/pairing/complete",
                "https://192.168.1.20:32400/api/devices/dev-1/capabilities",
            ),
            requested,
        )
        assertEquals("https://192.168.1.20:32400", tokenStore.read()?.baseUrl)
        assertEquals(
            "https://192.168.1.20:32400/api/devices/dev-1/events",
            clients.events.eventsUrl("dev-1"),
        )
    }

    @Test
    fun manualUrl_replacesDiscoveredHostForPairingAndEvents() = runTest {
        val requested = mutableListOf<String>()
        val tokenStore = FakeTokenStore()
        val clients =
            PlixClients(
                initialBaseUrl = "https://10.0.2.2:32400",
                tokenStore = tokenStore,
                capabilities = { TvCapabilities.report { true } },
                httpClientFactory = { _, _ -> recordingClient(requested) },
            )

        clients.applyServerUrl("https://192.168.1.20:32400")
        clients.applyServerUrl("https://192.168.1.50:32400")
        clients.pairing.pair(pin = "654321", deviceName = "TV")

        assertEquals(
            listOf(
                "https://192.168.1.50:32400/api/pairing/complete",
                "https://192.168.1.50:32400/api/devices/dev-1/capabilities",
            ),
            requested,
        )
        assertEquals("https://192.168.1.50:32400", tokenStore.read()?.baseUrl)
        assertEquals(
            "https://192.168.1.50:32400/api/devices/dev-1/events",
            clients.events.eventsUrl("dev-1"),
        )
    }

    @Test
    fun refreshTlsFromStore_rebuildsPinnedClientAfterPairing() = runTest {
        val buildArgs = mutableListOf<Pair<String?, Boolean>>()
        val tokenStore = FakeTokenStore()
        val clients =
            PlixClients(
                initialBaseUrl = "https://10.0.2.2:32400",
                tokenStore = tokenStore,
                capabilities = { TvCapabilities.report { true } },
                httpClientFactory = { pin, trustOnFirstUse ->
                    buildArgs += pin to trustOnFirstUse
                    recordingClient(mutableListOf())
                },
            )

        clients.applyServerUrl("https://192.168.1.20:32400")
        assertEquals(true, clients.lastTrustOnFirstUse)
        clients.pairing.pair(pin = "123456", deviceName = "TV")
        buildArgs.clear()
        clients.refreshTlsFromStore()

        assertEquals(false, clients.lastTrustOnFirstUse)
        assertEquals(1, buildArgs.size)
        assertEquals(TEST_CERT, buildArgs.single().first)
        assertEquals(false, buildArgs.single().second)
    }

    @Test
    fun applyServerUrl_rebuildsWhenStoredPinAppearsWithoutUrlChange() = runTest {
        val buildArgs = mutableListOf<Pair<String?, Boolean>>()
        val tokenStore = FakeTokenStore()
        val clients =
            PlixClients(
                initialBaseUrl = "https://10.0.2.2:32400",
                tokenStore = tokenStore,
                capabilities = { TvCapabilities.report { true } },
                httpClientFactory = { pin, trustOnFirstUse ->
                    buildArgs += pin to trustOnFirstUse
                    recordingClient(mutableListOf())
                },
            )

        clients.applyServerUrl("https://192.168.1.20:32400")
        assertEquals(true, clients.lastTrustOnFirstUse)
        clients.pairing.pair(pin = "123456", deviceName = "TV")
        buildArgs.clear()
        clients.applyServerUrl("https://192.168.1.20:32400")

        assertEquals(false, clients.lastTrustOnFirstUse)
        assertEquals(1, buildArgs.size)
        assertEquals(TEST_CERT, buildArgs.single().first)
        assertEquals(false, buildArgs.single().second)
    }

    @Test
    fun applyServerUrl_addsSchemeAndStripsTrailingSlash() = runTest {
        val requested = mutableListOf<String>()
        val tokenStore = FakeTokenStore()
        val clients =
            PlixClients(
                initialBaseUrl = "https://10.0.2.2:32400",
                tokenStore = tokenStore,
                capabilities = { TvCapabilities.report { true } },
                httpClientFactory = { _, _ -> recordingClient(requested) },
            )

        clients.applyServerUrl("192.168.1.20:32400/")
        clients.pairing.pair(pin = "123456", deviceName = "TV")

        assertEquals("https://192.168.1.20:32400", clients.baseUrl)
        assertEquals(
            listOf(
                "https://192.168.1.20:32400/api/pairing/complete",
                "https://192.168.1.20:32400/api/devices/dev-1/capabilities",
            ),
            requested,
        )
        assertEquals("https://192.168.1.20:32400", tokenStore.read()?.baseUrl)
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
                        """{"deviceId":"dev-1","token":"tok","certSha256":"$TEST_CERT"}"""
                            .toResponseBody("application/json".toMediaType()),
                    )
                    .build()
            }
            .build()
}
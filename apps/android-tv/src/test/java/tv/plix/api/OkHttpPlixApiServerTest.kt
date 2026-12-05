package tv.plix.api

import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlinx.coroutines.test.runTest
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import tv.plix.capabilities.TvCapabilities
import tv.plix.pairing.FakeTokenStore
import tv.plix.pairing.StoredDevice

class OkHttpPlixApiServerTest {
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
                baseUrl = server.url("/").toString().trimEnd('/'),
                token = "secret-token",
                deviceId = "tv-self",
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
    fun serverInfo_getsBearerAndDecodesResponse() = runTest {
        server.enqueue(
            MockResponse()
                .setResponseCode(200)
                .setBody("""{"name":"NIKOS-PC","version":"0.4.0","apiVersion":"0.3.0-slice3"}"""),
        )

        val info = api.serverInfo()

        assertEquals("NIKOS-PC", info.name)
        assertEquals("0.4.0", info.version)
        assertEquals("0.3.0-slice3", info.apiVersion)
        val recorded = server.takeRequest()
        assertEquals("GET", recorded.method)
        assertEquals("/api/server", recorded.path)
        assertEquals("Bearer secret-token", recorded.getHeader("Authorization"))
    }

    @Test
    fun deleteDevice_sendsDeleteWithBearer() = runTest {
        server.enqueue(MockResponse().setResponseCode(204))

        api.deleteDevice("tv-self")

        val recorded = server.takeRequest()
        assertEquals("DELETE", recorded.method)
        assertEquals("/api/devices/tv-self", recorded.path)
        assertEquals("Bearer secret-token", recorded.getHeader("Authorization"))
    }

    @Test
    fun serverInfo_failedResponse_throwsPlixHttpExceptionWithCode() = runTest {
        server.enqueue(MockResponse().setResponseCode(401))

        val error = assertFailsWith<PlixHttpException> { api.serverInfo() }

        assertEquals(401, error.code)
    }

    @Test
    fun getAndroidTvUpdateManifest_returnsNullOn204() = runTest {
        server.enqueue(MockResponse().setResponseCode(204))

        val manifest = api.getAndroidTvUpdateManifest()

        assertEquals(null, manifest)
        val recorded = server.takeRequest()
        assertEquals("/api/updates/android-tv", recorded.path)
        assertEquals("Bearer secret-token", recorded.getHeader("Authorization"))
    }

    @Test
    fun getAndroidTvUpdateManifest_decodesJson() = runTest {
        server.enqueue(
            MockResponse()
                .setResponseCode(200)
                .setBody(
                    """{
                    "versionName":"1.2.3",
                    "versionCode":42,
                    "sha256":"abc",
                    "size":11,
                    "fileName":"plix-tv.apk",
                    "minSdk":23
                }""".trimIndent(),
                ),
        )

        val manifest = api.getAndroidTvUpdateManifest()

        assertEquals("1.2.3", manifest?.versionName)
        assertEquals(42, manifest?.versionCode)
        assertEquals("plix-tv.apk", manifest?.fileName)
    }

    @Test
    fun downloadAndroidTvApk_unsafeFileName_throwsWithoutRequest() = runTest {
        val output = java.io.ByteArrayOutputStream()
        val error =
            assertFailsWith<PlixHttpException> {
                api.downloadAndroidTvApk("../../evil.apk", output)
            }

        assertEquals(400, error.code)
        assertEquals(0, server.requestCount)
    }

    @Test
    fun downloadAndroidTvApk_streamsBodyWithBearer() = runTest {
        server.enqueue(
            MockResponse()
                .setResponseCode(200)
                .setBody("apk-bytes"),
        )

        val output = java.io.ByteArrayOutputStream()
        api.downloadAndroidTvApk("plix-tv.apk", output)

        assertEquals("apk-bytes", output.toString(Charsets.UTF_8))
        val recorded = server.takeRequest()
        assertEquals("/updates/android-tv/plix-tv.apk", recorded.path)
        assertEquals("Bearer secret-token", recorded.getHeader("Authorization"))
    }

    @Test
    fun listDevices_decodesDeviceList() = runTest {
        server.enqueue(
            MockResponse()
                .setResponseCode(200)
                .setBody(
                    """[
                    {"id":"tv-self","name":"Living room TV","kind":"tv"},
                    {"id":"phone-1","name":"Pixel","kind":"phone"}
                ]""".trimIndent(),
                ),
        )

        val devices = api.listDevices()

        assertEquals(2, devices.size)
        assertEquals("Living room TV", devices.single { it.id == "tv-self" }.name)
        assertEquals("tv", devices.single { it.id == "tv-self" }.kind)
    }
}
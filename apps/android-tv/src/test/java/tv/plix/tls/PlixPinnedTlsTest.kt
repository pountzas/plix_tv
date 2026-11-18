package tv.plix.tls

import kotlin.test.Test
import kotlin.test.assertFailsWith
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.mockwebserver.MockWebServer

class PlixPinnedTlsTest {
    @Test
    fun rejects_certificate_when_pin_does_not_match() {
        val server = MockWebServer()
        server.start()
        server.enqueue(
            okhttp3.mockwebserver.MockResponse()
                .setResponseCode(200)
                .setBody("ok"),
        )
        val wrongPin = "00".repeat(32)
        val client = plixOkHttpClient(wrongPin)
        assertFailsWith<Exception> {
            client.newCall(Request.Builder().url(server.url("/health")).build()).execute().close()
        }
        server.shutdown()
    }
}
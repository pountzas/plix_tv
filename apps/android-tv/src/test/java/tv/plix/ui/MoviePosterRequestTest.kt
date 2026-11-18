package tv.plix.ui

import kotlin.test.AfterTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer

class MoviePosterRequestTest {
    private val server = MockWebServer()

    @AfterTest
    fun tearDown() {
        server.shutdown()
    }

    @Test
    fun fetchPosterBytes_returnsNullWithoutCertPin() {
        server.start()
        val baseUrl = server.url("/").toString().trimEnd('/')
        val poster = moviePosterRequest("/images/m1", baseUrl, "secret")
        checkNotNull(poster)
        assertNull(fetchPosterBytes(poster, certSha256 = null))
        assertNull(fetchPosterBytes(poster, certSha256 = "  "))
        assertEquals(0, server.requestCount)
    }

    @Test
    fun moviePosterRequest_usesBearerWhenPosterUrlIsPresent() {
        server.start()
        val jpeg = byteArrayOf(0xFF.toByte(), 0xD8.toByte(), 0x66, 0x61, 0x6B, 0x65)
        server.enqueue(MockResponse().setResponseCode(200).setBody(okio.Buffer().write(jpeg)))
        val baseUrl = server.url("/").toString().trimEnd('/')

        val poster = moviePosterRequest("/images/m1", baseUrl, "secret")
        checkNotNull(poster)
        val bytes =
            fetchPosterBytes(
                poster,
                certSha256 = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
            )

        val recorded = server.takeRequest()
        assertEquals("/images/m1", recorded.path)
        assertEquals("Bearer secret", recorded.getHeader("Authorization"))
        assertEquals(jpeg.toList(), bytes?.toList())
    }

    @Test
    fun moviePosterRequest_isNullWhenPosterUrlIsMissing() {
        assertNull(moviePosterRequest(null, "http://10.0.2.2:32400", "secret"))
        assertNull(moviePosterRequest("   ", "http://10.0.2.2:32400", "secret"))
    }
}

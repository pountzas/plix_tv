package expo.modules.plixpinnedhttp

import kotlin.test.AfterTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okhttp3.mockwebserver.RecordedRequest

class PinnedPlaybackProxyTest {
  private val server = MockWebServer()

  @AfterTest
  fun tearDown() {
    server.shutdown()
  }

  @Test
  fun proxy_keepsUpstreamOpenUntilClientFinishesReading() {
    server.start()
    val body = ByteArray(64 * 1024) { 7 }
    server.enqueue(MockResponse().setResponseCode(200).setBody(okio.Buffer().write(body)))

    val pin = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
    val local =
      PinnedPlaybackProxy.localUrl(
        upstreamUrl = server.url("/media").toString(),
        headers = emptyMap(),
        certSha256 = pin,
      )
    val client = OkHttpClient()
    client.newCall(Request.Builder().url(local).build()).execute().use { response ->
      assertEquals(200, response.code)
      val stream = checkNotNull(response.body?.byteStream())
      val first = ByteArray(1024)
      assertEquals(1024, stream.read(first))
      val rest = stream.readBytes()
      assertEquals(body.size - 1024, rest.size)
    }
    assertEquals(1, server.requestCount)
    server.takeRequest()
  }

  @Test
  fun proxy_forwardsRangeAndReturnsPartialContent() {
    server.start()
    server.enqueue(
      MockResponse()
        .setResponseCode(206)
        .setHeader("Content-Range", "bytes 0-3/8")
        .setBody("abcd"),
    )
    val pin = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
    val local =
      PinnedPlaybackProxy.localUrl(
        upstreamUrl = server.url("/media").toString(),
        headers = emptyMap(),
        certSha256 = pin,
      )
    val client = OkHttpClient()
    client
      .newCall(
        Request.Builder().url(local).header("Range", "bytes=0-3").build(),
      ).execute()
      .use { response ->
        assertEquals(206, response.code)
        assertEquals("abcd", response.body?.string())
        assertEquals("bytes 0-3/8", response.header("Content-Range"))
      }
    val upstream: RecordedRequest = server.takeRequest()
    assertEquals("bytes=0-3", upstream.getHeader("Range"))
  }

  @Test
  fun localUrl_requiresCertPin() {
    assertFailsWith<IllegalArgumentException> {
      PinnedPlaybackProxy.localUrl("http://127.0.0.1/x", emptyMap(), null)
    }
  }
}
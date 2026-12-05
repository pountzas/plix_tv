package expo.modules.plixpinnedhttp

import kotlin.test.AfterTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okhttp3.mockwebserver.RecordedRequest
import okhttp3.tls.HandshakeCertificates
import okhttp3.tls.HeldCertificate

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
  fun proxy_rejectsMismatchedTlsPin_andAcceptsMatchingPin() {
    val held = HeldCertificate.Builder().addSubjectAlternativeName("localhost").build()
    val pin = leafSha256Hex(held.certificate)
    val wrongPin = "00".repeat(32)
    val serverCerts =
      HandshakeCertificates.Builder()
        .heldCertificate(held)
        .build()
    server.useHttps(serverCerts.sslSocketFactory(), false)
    server.start()
    server.enqueue(MockResponse().setResponseCode(200).setBody("tls-ok"))
    server.enqueue(MockResponse().setResponseCode(200).setBody("tls-ok"))

    val rejectLocal =
      PinnedPlaybackProxy.localUrl(
        upstreamUrl = server.url("/secure").toString(),
        headers = emptyMap(),
        certSha256 = wrongPin,
      )
    val okClient = OkHttpClient()
    okClient.newCall(Request.Builder().url(rejectLocal).build()).execute().use { response ->
      assertFalse(response.isSuccessful)
    }

    val acceptLocal =
      PinnedPlaybackProxy.localUrl(
        upstreamUrl = server.url("/secure").toString(),
        headers = emptyMap(),
        certSha256 = pin,
      )
    okClient.newCall(Request.Builder().url(acceptLocal).build()).execute().use { response ->
      assertEquals(200, response.code)
      assertEquals("tls-ok", response.body?.string())
    }
  }

  @Test
  fun localUrl_requiresCertPin() {
    assertFailsWith<IllegalArgumentException> {
      PinnedPlaybackProxy.localUrl("http://127.0.0.1/x", emptyMap(), null)
    }
  }

  @Test
  fun proxy_emitsSingleContentLengthHeaderOnPartialContent() {
    server.start()
    server.enqueue(
      MockResponse()
        .setResponseCode(206)
        .setHeader("Content-Range", "bytes 0-3/100")
        .setHeader("Accept-Ranges", "bytes")
        .setHeader("Content-Length", "4")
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
      .newCall(Request.Builder().url(local).header("Range", "bytes=0-3").build())
      .execute()
      .use { response ->
        assertEquals(206, response.code)
        assertEquals(1, response.headers("Content-Length").size)
        assertEquals("4", response.header("Content-Length"))
      }
  }

  @Test
  fun proxy_servesSequentialRangeRequestsOnSameRoute() {
    server.start()
    val chunkA = ByteArray(8192) { 1 }
    val chunkB = ByteArray(8192) { 2 }
    server.enqueue(
      MockResponse()
        .setResponseCode(206)
        .setHeader("Content-Range", "bytes 0-8191/16384")
        .setHeader("Accept-Ranges", "bytes")
        .setBody(okio.Buffer().write(chunkA)),
    )
    server.enqueue(
      MockResponse()
        .setResponseCode(206)
        .setHeader("Content-Range", "bytes 8192-16383/16384")
        .setHeader("Accept-Ranges", "bytes")
        .setBody(okio.Buffer().write(chunkB)),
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
      .newCall(Request.Builder().url(local).header("Range", "bytes=0-8191").build())
      .execute()
      .use { first ->
        assertEquals(206, first.code)
        assertEquals(8192, first.body?.bytes()?.size)
      }
    client
      .newCall(Request.Builder().url(local).header("Range", "bytes=8192-16383").build())
      .execute()
      .use { second ->
        assertEquals(206, second.code)
        assertEquals(8192, second.body?.bytes()?.size)
      }

    assertEquals(2, server.requestCount)
    assertEquals("bytes=0-8191", server.takeRequest().getHeader("Range"))
    assertEquals("bytes=8192-16383", server.takeRequest().getHeader("Range"))
  }
}
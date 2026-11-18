package expo.modules.plixpinnedhttp

import fi.iki.elonen.NanoHTTPD
import java.io.FilterInputStream
import java.io.InputStream
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import okhttp3.Request
import okhttp3.Response as OkHttpResponse

private data class PlaybackTarget(
  val upstreamUrl: String,
  val headers: Map<String, String>,
  val certSha256: String,
)

internal object PinnedPlaybackProxy {
  private val routes = ConcurrentHashMap<String, PlaybackTarget>()
  private val server: NanoHTTPD by lazy {
    object : NanoHTTPD("127.0.0.1", 0) {
      override fun serve(session: IHTTPSession): Response {
        val routeId = session.uri.trimStart('/').substringBefore('?')
        val target =
          routes[routeId]
            ?: return newFixedLengthResponse(Response.Status.NOT_FOUND, MIME_PLAINTEXT, "unknown route")
        if (target.certSha256.isBlank()) {
          return newFixedLengthResponse(Response.Status.FORBIDDEN, MIME_PLAINTEXT, "cert pin required")
        }
        val (client, _) = pinnedOkHttpClient(target.certSha256, trustOnFirstUse = false)
        val builder = Request.Builder().url(target.upstreamUrl).get()
        target.headers.forEach { (key, value) -> builder.header(key, value) }
        session.headers["range"]?.let { builder.header("Range", it) }
        val upstream: OkHttpResponse
        try {
          upstream = client.newCall(builder.build()).execute()
        } catch (error: Exception) {
          return newFixedLengthResponse(
            Response.Status.lookup(502) ?: Response.Status.INTERNAL_ERROR,
            MIME_PLAINTEXT,
            error.message ?: "upstream failed",
          )
        }
        val body = upstream.body
        if (body == null) {
          upstream.close()
          return newFixedLengthResponse(
            Response.Status.lookup(502) ?: Response.Status.INTERNAL_ERROR,
            MIME_PLAINTEXT,
            "empty upstream body",
          )
        }
        val mime = upstream.header("Content-Type") ?: "application/octet-stream"
        val status = Response.Status.lookup(upstream.code) ?: Response.Status.OK
        val stream = UpstreamBodyInputStream(body.byteStream(), upstream)
        val length = body.contentLength()
        val response =
          if (length >= 0) {
            newFixedLengthResponse(status, mime, stream, length)
          } else {
            newChunkedResponse(status, mime, stream)
          }
        upstream.header("Content-Range")?.let { response.addHeader("Content-Range", it) }
        upstream.header("Accept-Ranges")?.let { response.addHeader("Accept-Ranges", it) }
        upstream.header("Content-Length")?.let { response.addHeader("Content-Length", it) }
        return response
      }
    }.also { it.start(NanoHTTPD.SOCKET_READ_TIMEOUT, false) }
  }

  fun localUrl(upstreamUrl: String, headers: Map<String, String>, certSha256: String?): String {
    val pin =
      certSha256?.trim()?.lowercase()
        ?: throw IllegalArgumentException("cert pin required for pinned playback")
  if (pin.isEmpty()) {
      throw IllegalArgumentException("cert pin required for pinned playback")
    }
    val routeId = UUID.randomUUID().toString()
    routes[routeId] = PlaybackTarget(upstreamUrl, headers, pin)
    val port = server.listeningPort
    return "http://127.0.0.1:$port/$routeId"
  }
}

private class UpstreamBodyInputStream(
  private val bodyStream: InputStream,
  private val upstream: OkHttpResponse,
) : FilterInputStream(bodyStream) {
  override fun close() {
    try {
      super.close()
    } finally {
      upstream.close()
    }
  }
}
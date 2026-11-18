package expo.modules.plixpinnedhttp

import fi.iki.elonen.NanoHTTPD
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import okhttp3.Request

private data class PlaybackTarget(
  val upstreamUrl: String,
  val headers: Map<String, String>,
  val certSha256: String?,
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
        val (client, _) = pinnedOkHttpClient(target.certSha256, trustOnFirstUse = false)
        val builder = Request.Builder().url(target.upstreamUrl).get()
        target.headers.forEach { (key, value) -> builder.header(key, value) }
        return try {
          client.newCall(builder.build()).execute().use { upstream ->
            val mime = upstream.header("Content-Type") ?: "application/octet-stream"
            val body = upstream.body ?: return newFixedLengthResponse(
              Response.Status.BAD_GATEWAY,
              MIME_PLAINTEXT,
              "empty upstream body",
            )
            newFixedLengthResponse(
              Response.Status.lookup(upstream.code) ?: Response.Status.OK,
              mime,
              body.byteStream(),
              body.contentLength(),
            )
          }
        } catch (error: Exception) {
          newFixedLengthResponse(
            Response.Status.BAD_GATEWAY,
            MIME_PLAINTEXT,
            error.message ?: "upstream failed",
          )
        }
      }
    }.also { it.start(SOCKET_READ_TIMEOUT, false) }
  }

  fun localUrl(upstreamUrl: String, headers: Map<String, String>, certSha256: String?): String {
    val routeId = UUID.randomUUID().toString()
    routes[routeId] = PlaybackTarget(upstreamUrl, headers, certSha256)
    val port = server.listeningPort
    return "http://127.0.0.1:$port/$routeId"
  }
}
package expo.modules.plixpinnedhttp

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody

class PlixPinnedHttpModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("PlixPinnedHttp")

    AsyncFunction("fetchAsync") { url: String, options: Map<String, Any?> ->
      val certSha256 = options["certSha256"] as? String
      val trustOnFirstUse = options["trustOnFirstUse"] as? Boolean ?: false
      val method = (options["method"] as? String)?.uppercase() ?: "GET"
      @Suppress("UNCHECKED_CAST")
      val headers = (options["headers"] as? Map<String, String>) ?: emptyMap()
      val body = options["body"] as? String
      val (client, trustManager) = pinnedOkHttpClient(certSha256, trustOnFirstUse)
      val requestBuilder = Request.Builder().url(url)
      headers.forEach { (key, value) -> requestBuilder.header(key, value) }
      when (method) {
        "GET" -> requestBuilder.get()
        "DELETE" -> requestBuilder.delete()
        else -> {
          val mediaType = headers["content-type"]?.toMediaType() ?: "application/json".toMediaType()
          requestBuilder.method(method, body?.toRequestBody(mediaType))
        }
      }
      client.newCall(requestBuilder.build()).execute().use { response ->
        mapOf(
          "status" to response.code,
          "body" to response.body?.string().orEmpty(),
          "peerCertSha256" to trustManager.observedSha256,
        )
      }
    }

    AsyncFunction("playbackLocalUrlAsync") {
        url: String,
        headers: Map<String, String>,
        certSha256: String?,
      ->
      PinnedPlaybackProxy.localUrl(url, headers, certSha256)
    }
  }
}
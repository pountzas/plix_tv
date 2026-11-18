package tv.plix.ui

import okhttp3.OkHttpClient
import okhttp3.Request
import tv.plix.tls.plixOkHttpClient

data class MoviePosterRequest(
    val url: String,
    val authorization: String,
)

fun moviePosterRequest(
    posterUrl: String?,
    baseUrl: String,
    token: String,
): MoviePosterRequest? {
    if (posterUrl.isNullOrBlank() || token.isBlank()) {
        return null
    }
    val base = baseUrl.trimEnd('/')
    val path = if (posterUrl.startsWith("/")) posterUrl else "/$posterUrl"
    return MoviePosterRequest(
        url = "$base$path",
        authorization = "Bearer ${token.trim()}",
    )
}

fun fetchPosterBytes(
    poster: MoviePosterRequest,
    certSha256: String?,
    client: OkHttpClient? = null,
): ByteArray? {
    if (certSha256.isNullOrBlank()) {
        return null
    }
    val httpClient =
        client
            ?: plixOkHttpClient(
                certSha256 = certSha256,
                trustOnFirstUse = false,
            )
    httpClient.newCall(posterHttpRequest(poster)).execute().use { response ->
        if (!response.isSuccessful) {
            return null
        }
        return response.body?.bytes()
    }
}

internal fun posterHttpRequest(poster: MoviePosterRequest): Request =
    Request.Builder()
        .url(poster.url)
        .header("Authorization", poster.authorization)
        .build()


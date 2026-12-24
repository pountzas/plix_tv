package tv.plix.api

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.OutputStream
import tv.plix.capabilities.ReportedCapabilities
import tv.plix.pairing.TokenStore

class PlixHttpException(
    val code: Int,
    message: String,
) : IllegalStateException(message)

class OkHttpPlixApi(
    private val baseUrl: String,
    private val tokenStore: TokenStore,
    private val capabilities: () -> ReportedCapabilities,
    private val client: OkHttpClient = OkHttpClient(),
    private val json: Json = Json { ignoreUnknownKeys = true },
) : PlixApi {
    override suspend fun completePairing(
        pin: String,
        deviceName: String,
        deviceKind: String,
    ): PairingComplete =
        withContext(Dispatchers.IO) {
            val body =
                json.encodeToString(
                    PairingCompleteRequest(pin = pin, deviceName = deviceName, deviceKind = deviceKind),
                )
            val request =
                Request.Builder()
                    .url(joinUrl("/api/pairing/complete"))
                    .post(body.toRequestBody(JSON))
                    .build()
            execute(request) { text ->
                val parsed = json.decodeFromString<PairingCompleteResponse>(text)
                PairingComplete(
                    deviceId = parsed.deviceId,
                    token = parsed.token,
                    certSha256 = parsed.certSha256,
                )
            }
        }

    override suspend fun listMovies(): List<MovieDto> =
        withContext(Dispatchers.IO) {
            val request =
                Request.Builder()
                    .url(joinUrl("/api/movies"))
                    .get()
                    .applyAuth()
                    .build()
            execute(request) { text -> json.decodeFromString(text) }
        }

    override suspend fun getMovie(movieId: String): MovieDetailDto =
        withContext(Dispatchers.IO) {
            val request =
                Request.Builder()
                    .url(apiUrl("api", "movies", movieId))
                    .get()
                    .applyAuth()
                    .build()
            execute(request) { text -> json.decodeFromString(text) }
        }

    override suspend fun listMovieVersions(movieId: String): List<MediaVersionDto> =
        withContext(Dispatchers.IO) {
            val request =
                Request.Builder()
                    .url(apiUrl("api", "movies", movieId, "versions"))
                    .get()
                    .applyAuth()
                    .build()
            execute(request) { text -> json.decodeFromString(text) }
        }

    override suspend fun getMovieWatchProviders(
        movieId: String,
        region: String,
    ): WatchProvidersDto =
        withContext(Dispatchers.IO) {
            val request =
                Request.Builder()
                    .url(watchProvidersUrl(region, "api", "movies", movieId))
                    .get()
                    .applyAuth()
                    .build()
            execute(request) { text -> json.decodeFromString(text) }
        }

    override suspend fun getShowWatchProviders(
        showId: String,
        region: String,
    ): WatchProvidersDto =
        withContext(Dispatchers.IO) {
            val request =
                Request.Builder()
                    .url(watchProvidersUrl(region, "api", "shows", showId))
                    .get()
                    .applyAuth()
                    .build()
            execute(request) { text -> json.decodeFromString(text) }
        }

    override suspend fun listShows(): List<ShowDto> =
        withContext(Dispatchers.IO) {
            val request =
                Request.Builder()
                    .url(joinUrl("/api/shows"))
                    .get()
                    .applyAuth()
                    .build()
            execute(request) { text -> json.decodeFromString(text) }
        }

    override suspend fun listMemories(): List<MemoryItemDto> =
        withContext(Dispatchers.IO) {
            val results = mutableListOf<MemoryItemDto>()
            var offset = 0
            while (true) {
                val page = fetchMemoriesPage(MEMORIES_PAGE_SIZE, offset)
                if (page.size > MEMORIES_PAGE_SIZE) {
                    return@withContext page
                }
                results.addAll(page)
                if (page.size < MEMORIES_PAGE_SIZE) {
                    break
                }
                offset += page.size
            }
            results
        }

    private suspend fun fetchMemoriesPage(
        limit: Int,
        offset: Int,
    ): List<MemoryItemDto> {
        val root =
            baseUrl.trimEnd('/').toHttpUrlOrNull()
                ?: throw IllegalArgumentException("Invalid Plix base URL: $baseUrl")
        val url =
            root
                .newBuilder()
                .addPathSegment("api")
                .addPathSegment("memories")
                .addQueryParameter("limit", limit.toString())
                .addQueryParameter("offset", offset.toString())
                .build()
        val request =
            Request.Builder()
                .url(url)
                .get()
                .applyAuth()
                .build()
        return execute(request) { text -> json.decodeFromString(text) }
    }

    override suspend fun getShow(showId: String): ShowDetailDto =
        withContext(Dispatchers.IO) {
            val request =
                Request.Builder()
                    .url(apiUrl("api", "shows", showId))
                    .get()
                    .applyAuth()
                    .build()
            execute(request) { text -> json.decodeFromString(text) }
        }

    override suspend fun listContinueWatching(): List<ContinueWatchingItemDto> =
        withContext(Dispatchers.IO) {
            val request =
                Request.Builder()
                    .url(joinUrl("/api/continue-watching"))
                    .get()
                    .applyAuth()
                    .build()
            execute(request) { text -> json.decodeFromString(text) }
        }

    override suspend fun listGreekFreeTvChannels(region: String): List<GreekFreeTvChannelDto> =
        withContext(Dispatchers.IO) {
            val normalized = region.trim().ifBlank { "GR" }.uppercase()
            val url =
                baseUrl.trimEnd('/').toHttpUrlOrNull()
                    ?.newBuilder()
                    ?.addPathSegments("api/greek-free-tv/channels")
                    ?.addQueryParameter("region", normalized)
                    ?.build()
                    ?: throw IllegalArgumentException("Invalid Plix base URL: $baseUrl")
            val request =
                Request.Builder()
                    .url(url)
                    .get()
                    .applyAuth()
                    .build()
            execute(request) { text -> json.decodeFromString(text) }
        }

    override suspend fun getGreekFreeTvPlayerSelectorConfig(): GreekFreeTvPlayerSelectorConfigDto =
        withContext(Dispatchers.IO) {
            val request =
                Request.Builder()
                    .url(joinUrl("/api/greek-free-tv/player-selector-config"))
                    .get()
                    .applyAuth()
                    .build()
            execute(request) { text -> json.decodeFromString(text) }
        }

    override suspend fun putProgress(
        mediaId: String,
        body: ProgressWriteDto,
    ) {
        withContext(Dispatchers.IO) {
            val encoded =
                json.encodeToString(body)
            val request =
                Request.Builder()
                    .url(apiUrl("api", "progress", mediaId))
                    .put(encoded.toRequestBody(JSON))
                    .applyAuth()
                    .build()
            execute(request) { }
        }
    }

    override suspend fun listShowEpisodes(showId: String): List<EpisodeDto> =
        withContext(Dispatchers.IO) {
            val request =
                Request.Builder()
                    .url(apiUrl("api", "shows", showId, "episodes"))
                    .get()
                    .applyAuth()
                    .build()
            execute(request) { text -> json.decodeFromString(text) }
        }

    override suspend fun createPlaybackSession(
        mediaId: String,
        mediaKind: String,
    ): PlaybackSessionDto =
        withContext(Dispatchers.IO) {
            val body =
                json.encodeToString(
                    PlaybackSessionRequest(
                        mediaId = mediaId,
                        mediaKind = mediaKind,
                        clientCapabilities = capabilities(),
                    ),
                )
            val request =
                Request.Builder()
                    .url(joinUrl("/api/playback/session"))
                    .post(body.toRequestBody(JSON))
                    .applyAuth()
                    .build()
            execute(request) { text -> json.decodeFromString(text) }
        }

    override suspend fun putDeviceCapabilities(
        deviceId: String,
        capabilities: ReportedCapabilities,
    ) {
        withContext(Dispatchers.IO) {
            val body = json.encodeToString(capabilities)
            val request =
                Request.Builder()
                    .url(apiUrl("api", "devices", deviceId, "capabilities"))
                    .put(body.toRequestBody(JSON))
                    .applyAuth()
                    .build()
            execute(request) { }
        }
    }

    override suspend fun deletePlaybackSession(sessionId: String) {
        withContext(Dispatchers.IO) {
            val request =
                Request.Builder()
                    .url(joinUrl("/api/playback/session/$sessionId"))
                    .delete()
                    .applyAuth()
                    .build()
            execute(request) { }
        }
    }

    override suspend fun putSessionPosition(sessionId: String, positionMs: Long) {
        withContext(Dispatchers.IO) {
            val body = json.encodeToString(ProgressBody(positionMs = positionMs))
            val request =
                Request.Builder()
                    .url(joinUrl("/api/playback/$sessionId/position"))
                    .put(body.toRequestBody(JSON))
                    .applyAuth()
                    .build()
            execute(request) { }
        }
    }

    override suspend fun serverInfo(): ServerInfoDto =
        withContext(Dispatchers.IO) {
            val request =
                Request.Builder()
                    .url(joinUrl("/api/server"))
                    .get()
                    .applyAuth()
                    .build()
            execute(request) { text -> json.decodeFromString(text) }
        }

    override suspend fun listDevices(): List<DeviceDto> =
        withContext(Dispatchers.IO) {
            val request =
                Request.Builder()
                    .url(joinUrl("/api/devices"))
                    .get()
                    .applyAuth()
                    .build()
            execute(request) { text -> json.decodeFromString(text) }
        }

    override suspend fun deleteDevice(deviceId: String) {
        withContext(Dispatchers.IO) {
            val request =
                Request.Builder()
                    .url(apiUrl("api", "devices", deviceId))
                    .delete()
                    .applyAuth()
                    .build()
            execute(request) { }
        }
    }

    override suspend fun getAndroidTvUpdateManifest(): UpdateManifestDto? =
        withContext(Dispatchers.IO) {
            val request =
                Request.Builder()
                    .url(joinUrl("/api/updates/android-tv"))
                    .get()
                    .applyAuth()
                    .build()
            client.newCall(request).execute().use { response ->
                when (response.code) {
                    204 -> null
                    in 200..299 -> {
                        val text = response.body?.string().orEmpty()
                        json.decodeFromString<UpdateManifestDto>(text)
                    }
                    else ->
                        throw PlixHttpException(
                            response.code,
                            "${request.method} ${request.url.encodedPath} failed: ${response.code}",
                        )
                }
            }
        }

    override suspend fun downloadAndroidTvApk(fileName: String, output: OutputStream) =
        withContext(Dispatchers.IO) {
            if (!isSafeAndroidTvApkFileName(fileName)) {
                throw PlixHttpException(
                    400,
                    "GET /updates/android-tv/$fileName rejected: unsafe APK file name",
                )
            }
            val request =
                Request.Builder()
                    .url(apiUrl("updates", "android-tv", fileName))
                    .get()
                    .applyAuth()
                    .build()
            client.newCall(request).execute().use { response ->
                if (!response.isSuccessful) {
                    throw PlixHttpException(
                        response.code,
                        "${request.method} ${request.url.encodedPath} failed: ${response.code}",
                    )
                }
                response.body?.byteStream()?.use { input ->
                    input.copyTo(output)
                }
                Unit
            }
        }

    override suspend fun getNextEpisode(episodeId: String): EpisodeDto? =
        withContext(Dispatchers.IO) {
            val request =
                Request.Builder()
                    .url(apiUrl("api", "episodes", episodeId, "next"))
                    .get()
                    .applyAuth()
                    .build()
            client.newCall(request).execute().use { response ->
                when (response.code) {
                    204 -> null
                    in 200..299 -> {
                        val text = response.body?.string().orEmpty()
                        json.decodeFromString<EpisodeDto>(text)
                    }
                    else ->
                        throw PlixHttpException(
                            response.code,
                            "${request.method} ${request.url.encodedPath} failed: ${response.code}",
                        )
                }
            }
        }

    private fun Request.Builder.applyAuth(): Request.Builder {
        val token = tokenStore.read()?.token
        if (!token.isNullOrBlank()) {
            header("Authorization", "Bearer $token")
        }
        return this
    }

    private fun joinUrl(path: String): String {
        val base = baseUrl.trimEnd('/')
        return if (path.startsWith("/")) "$base$path" else "$base/$path"
    }

    private fun apiUrl(vararg pathSegments: String): String {
        val root =
            baseUrl.trimEnd('/').toHttpUrlOrNull()
                ?: throw IllegalArgumentException("Invalid Plix base URL: $baseUrl")
        val builder = root.newBuilder()
        pathSegments.forEach { builder.addPathSegment(it) }
        return builder.build().toString()
    }

    private fun watchProvidersUrl(
        region: String,
        vararg pathSegments: String,
    ): String {
        val root =
            baseUrl.trimEnd('/').toHttpUrlOrNull()
                ?: throw IllegalArgumentException("Invalid Plix base URL: $baseUrl")
        val builder = root.newBuilder()
        pathSegments.forEach { builder.addPathSegment(it) }
        builder.addPathSegment("watch-providers")
        val normalizedRegion = region.trim().ifBlank { "GR" }.uppercase()
        builder.addQueryParameter("region", normalizedRegion)
        return builder.build().toString()
    }

    private inline fun <T> execute(
        request: Request,
        parse: (String) -> T,
    ): T {
        client.newCall(request).execute().use { response ->
            val text = response.body?.string().orEmpty()
            if (!response.isSuccessful) {
                throw PlixHttpException(
                    response.code,
                    "${request.method} ${request.url.encodedPath} failed: ${response.code}",
                )
            }
            return parse(text)
        }
    }

    companion object {
        private const val MEMORIES_PAGE_SIZE = 100
        private val JSON = "application/json; charset=utf-8".toMediaType()
    }
}

@Serializable
private data class PairingCompleteRequest(
    val pin: String,
    val deviceName: String,
    val deviceKind: String,
)

@Serializable
private data class PairingCompleteResponse(
    val deviceId: String,
    val token: String,
    val certSha256: String,
)

@Serializable
private data class ProgressBody(
    val positionMs: Long,
)

@Serializable
private data class PlaybackSessionRequest(
    val mediaId: String,
    val mediaKind: String,
    val clientCapabilities: ReportedCapabilities,
)

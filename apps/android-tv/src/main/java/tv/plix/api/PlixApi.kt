package tv.plix.api

import java.io.OutputStream
import tv.plix.capabilities.ReportedCapabilities

data class PairingComplete(
    val deviceId: String,
    val token: String,
    val certSha256: String,
)

interface PlixApi {
    suspend fun completePairing(pin: String, deviceName: String, deviceKind: String): PairingComplete

    suspend fun listMovies(): List<MovieDto>

    suspend fun getMovie(movieId: String): MovieDetailDto

    suspend fun listMovieVersions(movieId: String): List<MediaVersionDto>

    suspend fun getMovieWatchProviders(movieId: String, region: String = "GR"): WatchProvidersDto

    suspend fun getShowWatchProviders(showId: String, region: String = "GR"): WatchProvidersDto

    suspend fun listShows(): List<ShowDto>

    suspend fun listMemories(): List<MemoryItemDto>

    suspend fun getShow(showId: String): ShowDetailDto

    suspend fun listContinueWatching(): List<ContinueWatchingItemDto>

    suspend fun listGreekFreeTvChannels(region: String = "GR"): List<GreekFreeTvChannelDto>

    suspend fun getGreekFreeTvPlayerSelectorConfig(): GreekFreeTvPlayerSelectorConfigDto

    suspend fun putProgress(
        mediaId: String,
        body: ProgressWriteDto,
    )

    suspend fun listShowEpisodes(showId: String): List<EpisodeDto>

    suspend fun createPlaybackSession(mediaId: String, mediaKind: String): PlaybackSessionDto

    suspend fun putDeviceCapabilities(deviceId: String, capabilities: ReportedCapabilities)

    suspend fun deletePlaybackSession(sessionId: String)

    suspend fun putSessionPosition(sessionId: String, positionMs: Long)

    suspend fun serverInfo(): ServerInfoDto

    suspend fun listDevices(): List<DeviceDto>

    suspend fun deleteDevice(deviceId: String)

    /** Returns the successor episode, or null when the current one is the finale (HTTP 204). */
    suspend fun getNextEpisode(episodeId: String): EpisodeDto?

    /** Returns the published TV OTA manifest, or null when the server has none yet (HTTP 204). */
    suspend fun getAndroidTvUpdateManifest(): UpdateManifestDto?

    /** Streams the APK named in the manifest to [output]. */
    suspend fun downloadAndroidTvApk(fileName: String, output: OutputStream)
}

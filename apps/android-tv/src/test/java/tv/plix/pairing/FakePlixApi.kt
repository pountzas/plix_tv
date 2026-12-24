package tv.plix.pairing

import tv.plix.api.ContinueWatchingItemDto
import tv.plix.api.GreekFreeTvChannelDto
import tv.plix.api.GreekFreeTvPlayerSelectorConfigDto
import tv.plix.api.ProgressWriteDto
import tv.plix.api.DeviceDto
import tv.plix.api.EpisodeDto
import tv.plix.api.MediaVersionDto
import tv.plix.api.MemoryItemDto
import tv.plix.api.MovieDetailDto
import tv.plix.api.MovieDto
import tv.plix.api.PairingComplete
import tv.plix.api.PlaybackSessionDto
import tv.plix.api.PlixApi
import tv.plix.api.PlixHttpException
import tv.plix.api.ServerInfoDto
import tv.plix.api.ShowDetailDto
import tv.plix.api.ShowDto
import tv.plix.api.UpdateManifestDto
import tv.plix.api.WatchProvidersDto
import tv.plix.capabilities.ReportedCapabilities
import java.io.OutputStream

class FakePlixApi(
    private val response: PairingComplete,
    private val movies: List<MovieDto> = emptyList(),
    private val shows: List<ShowDto> = emptyList(),
    private val continueWatching: List<ContinueWatchingItemDto> = emptyList(),
    private val greekFreeTvChannels: List<GreekFreeTvChannelDto> = emptyList(),
    private val greekSelectorConfig: GreekFreeTvPlayerSelectorConfigDto =
        GreekFreeTvPlayerSelectorConfigDto(version = 1),
    private val memories: List<MemoryItemDto> = emptyList(),
    private val episodes: List<EpisodeDto> = emptyList(),
    private val showDetails: Map<String, ShowDetailDto> = emptyMap(),
    private val movieDetails: Map<String, MovieDetailDto> = emptyMap(),
    private val movieVersions: Map<String, List<MediaVersionDto>> = emptyMap(),
    private val session: PlaybackSessionDto =
        PlaybackSessionDto(mode = "direct_play", url = "/stream/m1", reason = null),
) : PlixApi {
    var lastPin: String? = null
        private set
    var lastDeviceName: String? = null
        private set
    var lastDeviceKind: String? = null
        private set
    var lastSessionMediaId: String? = null
        private set
    var lastSessionMediaKind: String? = null
        private set
    var lastProgressWrites: MutableList<Pair<String, ProgressWriteDto>> = mutableListOf()
        private set
    var deletedSessionId: String? = null
        private set
    var reportedPosition: Pair<String, Long>? = null
        private set
    var failCapabilities: Boolean = false
    var reportedCapabilitiesDeviceId: String? = null
        private set
    var reportedCapabilities: ReportedCapabilities? = null
        private set
    var capabilityReportCount: Int = 0
        private set
    var deletedDeviceId: String? = null
        private set
    var deleteDeviceHttpCode: Int? = null
    private val serverInfo =
        ServerInfoDto(name = "Plix Server", version = "0.4.0", apiVersion = "0.3.0-slice3")
    private val devices: List<DeviceDto> = emptyList()
    var androidTvUpdateManifest: UpdateManifestDto? = null
    var apkBytes: ByteArray = byteArrayOf()
    var apkDownloadFailure: Exception? = null
    var lastDownloadedApkName: String? = null
        private set
    var watchProvidersFailure: Exception? = null
    var movieWatchProvidersResponse: WatchProvidersDto? = null

    override suspend fun completePairing(
        pin: String,
        deviceName: String,
        deviceKind: String,
    ): PairingComplete {
        lastPin = pin
        lastDeviceName = deviceName
        lastDeviceKind = deviceKind
        return response
    }

    override suspend fun listMovies(): List<MovieDto> = movies

    override suspend fun getMovie(movieId: String): MovieDetailDto =
        movieDetails[movieId]
            ?: MovieDetailDto(
                id = movieId,
                title = "Movie",
                libraryId = "lib",
                fileName = "movie.mkv",
            )

    override suspend fun listMovieVersions(movieId: String): List<MediaVersionDto> =
        movieVersions[movieId].orEmpty()

    override suspend fun getMovieWatchProviders(
        movieId: String,
        region: String,
    ): WatchProvidersDto {
        watchProvidersFailure?.let { throw it }
        movieWatchProvidersResponse?.let { return it }
        return WatchProvidersDto(region = region)
    }

    override suspend fun getShowWatchProviders(
        showId: String,
        region: String,
    ): WatchProvidersDto {
        watchProvidersFailure?.let { throw it }
        return WatchProvidersDto(region = region)
    }

    override suspend fun listShows(): List<ShowDto> = shows

    override suspend fun listMemories(): List<MemoryItemDto> = memories

    override suspend fun getShow(showId: String): ShowDetailDto =
        showDetails[showId]
            ?: ShowDetailDto(
                id = showId,
                title = "Show",
                libraryId = "lib",
            )

    override suspend fun listContinueWatching(): List<ContinueWatchingItemDto> = continueWatching

    override suspend fun listGreekFreeTvChannels(region: String): List<GreekFreeTvChannelDto> =
        greekFreeTvChannels

    override suspend fun getGreekFreeTvPlayerSelectorConfig(): GreekFreeTvPlayerSelectorConfigDto =
        greekSelectorConfig

    override suspend fun putProgress(
        mediaId: String,
        body: ProgressWriteDto,
    ) {
        lastProgressWrites += mediaId to body
    }

    override suspend fun listShowEpisodes(showId: String): List<EpisodeDto> = episodes

    override suspend fun createPlaybackSession(
        mediaId: String,
        mediaKind: String,
    ): PlaybackSessionDto {
        lastSessionMediaId = mediaId
        lastSessionMediaKind = mediaKind
        return session
    }

    override suspend fun putDeviceCapabilities(
        deviceId: String,
        capabilities: ReportedCapabilities,
    ) {
        capabilityReportCount += 1
        if (failCapabilities) {
            error("capabilities report failed")
        }
        reportedCapabilitiesDeviceId = deviceId
        reportedCapabilities = capabilities
    }

    override suspend fun deletePlaybackSession(sessionId: String) {
        deletedSessionId = sessionId
    }

    override suspend fun putSessionPosition(sessionId: String, positionMs: Long) {
        reportedPosition = sessionId to positionMs
    }

    override suspend fun serverInfo(): ServerInfoDto = serverInfo

    override suspend fun listDevices(): List<DeviceDto> = devices

    override suspend fun deleteDevice(deviceId: String) {
        deletedDeviceId = deviceId
        val code = deleteDeviceHttpCode
        if (code != null) {
            throw PlixHttpException(code, "DELETE /api/devices/$deviceId failed: $code")
        }
    }

    var nextEpisodeById: Map<String, EpisodeDto?> = emptyMap()

    override suspend fun getNextEpisode(episodeId: String): EpisodeDto? =
        nextEpisodeById[episodeId]

    override suspend fun getAndroidTvUpdateManifest(): UpdateManifestDto? = androidTvUpdateManifest

    override suspend fun downloadAndroidTvApk(fileName: String, output: OutputStream) {
        apkDownloadFailure?.let { throw it }
        lastDownloadedApkName = fileName
        output.write(apkBytes)
    }
}

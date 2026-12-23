package tv.plix.api

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

@Serializable
data class MovieDto(
    val id: String,
    val title: String,
    val year: Int?,
    val libraryId: String,
    val posterUrl: String? = null,
)

@Serializable
data class VideoSummaryDto(
    val codec: String? = null,
    val width: Int? = null,
    val height: Int? = null,
)

@Serializable
data class AudioTrackDto(
    val index: Int,
    val codec: String? = null,
    val language: String? = null,
    val channels: Int? = null,
)

@Serializable
data class SubtitleTrackDto(
    val index: Int,
    val codec: String? = null,
    val language: String? = null,
)

@Serializable
data class MovieDetailDto(
    val id: String,
    val title: String,
    val year: Int? = null,
    val libraryId: String,
    val posterUrl: String? = null,
    val fileName: String,
    val path: String? = null,
    val durationMs: Long? = null,
    val video: VideoSummaryDto? = null,
    val audioTracks: List<AudioTrackDto> = emptyList(),
    val subtitleTracks: List<SubtitleTrackDto> = emptyList(),
    val progressMs: Long? = null,
    val watched: Boolean = false,
)

@Serializable
data class ShowDto(
    val id: String,
    val title: String,
    val libraryId: String,
    val posterUrl: String? = null,
    val seasonCount: Int = 0,
    val episodeCount: Int = 0,
    val expectedEpisodeCount: Int = 0,
)

@Serializable
enum class MemoryMediaKind {
    @SerialName("photo")
    Photo,

    @SerialName("video")
    Video,
}

@Serializable
data class MemoryItemDto(
    val id: String,
    val libraryId: String,
    val path: String,
    val mediaKind: MemoryMediaKind,
    val takenAt: String? = null,
    val width: Int? = null,
    val height: Int? = null,
    val durationMs: Long? = null,
)

@Serializable
data class ContinueWatchingItemDto(
    val mediaId: String,
    val mediaKind: String,
    val title: String,
    val showTitle: String? = null,
    val seasonNumber: Int? = null,
    val episodeNumber: Int? = null,
    val positionMs: Long? = null,
    val progressMode: String? = null,
    val durationMs: Long? = null,
    val posterUrl: String? = null,
)

@Serializable
data class GreekFreeTvChannelDto(
    val id: String,
    val libraryId: String,
    val channelId: String,
    val title: String,
    val officialPageUrl: String,
    val posterImageId: String? = null,
    val watched: Boolean = false,
)

@Serializable
data class GreekFreeTvPlayerSelectorChannelDto(
    val playMode: String? = null,
    val androidTvAppPackage: String? = null,
    val officialPagePlaySelector: String? = null,
)

@Serializable
data class GreekFreeTvPlayerSelectorConfigDto(
    val version: Int,
    val channels: Map<String, GreekFreeTvPlayerSelectorChannelDto> = emptyMap(),
)

@Serializable
data class ProgressWriteDto(
    val positionMs: Long? = null,
    val durationMs: Long? = null,
    val opened: Boolean = false,
    val watched: Boolean? = null,
)

@Serializable
data class SeasonSummaryDto(
    val seasonNumber: Int,
    val episodeCount: Int,
    val expectedEpisodeCount: Int = 0,
)

@Serializable
data class ShowDetailDto(
    val id: String,
    val title: String,
    val libraryId: String,
    val posterUrl: String? = null,
    val seasonCount: Int = 0,
    val episodeCount: Int = 0,
    val expectedEpisodeCount: Int = 0,
    val seasons: List<SeasonSummaryDto> = emptyList(),
    val resumeEpisodeId: String? = null,
)

@Serializable
data class EpisodeDto(
    val id: String,
    val seasonNumber: Int,
    val episodeNumber: Int,
    val title: String? = null,
    val missing: Boolean = false,
    val progressMs: Long = 0,
    val watched: Boolean = false,
    val durationMs: Long? = null,
)

@Serializable
data class ServerInfoDto(
    val name: String,
    val version: String,
    val apiVersion: String,
)

@Serializable
data class UpdateManifestDto(
    val versionName: String,
    val versionCode: Int,
    val sha256: String,
    val size: Long,
    val fileName: String,
    val minSdk: Int,
    val releaseNotes: String? = null,
)

@Serializable
data class DeviceDto(
    val id: String,
    val name: String,
    val kind: String,
    val isAdmin: Boolean = false,
    val maxPegi: Int? = null,
)

@Serializable
data class MediaVersionDto(
    val id: String,
    val label: String,
    val height: Int? = null,
    val edition: String? = null,
    val fileName: String,
)

@Serializable
data class WatchProviderDto(
  val providerId: Int,
  val name: String,
  val logoUrl: String? = null,
  val monetization: String,
  val displayPriority: Int,
)

@Serializable
data class WatchProvidersDto(
  val region: String,
  val tmdbWatchUrl: String? = null,
  val justwatchUrl: String? = null,
  val fetchedAt: String? = null,
  val providers: List<WatchProviderDto> = emptyList(),
)

@Serializable
data class PlaybackSessionDto(
    val mode: String,
    val url: String? = null,
    val reason: String? = null,
    val sessionId: String? = null,
)

fun decodeMovieDto(json: String): MovieDto = Json.decodeFromString(json)

fun decodeMovieDetail(json: String): MovieDetailDto = Json.decodeFromString(json)

fun decodeMovieList(json: String): List<MovieDto> = Json.decodeFromString(json)

fun decodeShowList(json: String): List<ShowDto> = Json.decodeFromString(json)

fun decodeShowDetail(json: String): ShowDetailDto = Json.decodeFromString(json)

fun decodeEpisodeList(json: String): List<EpisodeDto> = Json.decodeFromString(json)

fun decodeContinueWatchingList(json: String): List<ContinueWatchingItemDto> =
    Json.decodeFromString(json)

fun decodeMemoryItemList(json: String): List<MemoryItemDto> = Json.decodeFromString(json)

fun decodePlaybackSession(json: String): PlaybackSessionDto = Json.decodeFromString(json)

fun decodeMediaVersionList(json: String): List<MediaVersionDto> = Json.decodeFromString(json)

fun decodeWatchProviders(json: String): WatchProvidersDto = Json.decodeFromString(json)

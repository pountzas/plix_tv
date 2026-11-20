package tv.plix.api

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
data class ShowDto(
    val id: String,
    val title: String,
    val libraryId: String,
    val posterUrl: String? = null,
)

@Serializable
data class EpisodeDto(
    val id: String,
    val seasonNumber: Int,
    val episodeNumber: Int,
    val title: String? = null,
)

@Serializable
data class ServerInfoDto(
    val name: String,
    val version: String,
    val apiVersion: String,
)

@Serializable
data class DeviceDto(
    val id: String,
    val name: String,
    val kind: String,
)

@Serializable
data class PlaybackSessionDto(
    val mode: String,
    val url: String? = null,
    val reason: String? = null,
    val sessionId: String? = null,
)

fun decodeMovieDto(json: String): MovieDto = Json.decodeFromString(json)

fun decodeMovieList(json: String): List<MovieDto> = Json.decodeFromString(json)

fun decodeShowList(json: String): List<ShowDto> = Json.decodeFromString(json)

fun decodeEpisodeList(json: String): List<EpisodeDto> = Json.decodeFromString(json)

fun decodePlaybackSession(json: String): PlaybackSessionDto = Json.decodeFromString(json)

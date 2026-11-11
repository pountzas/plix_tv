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
data class PlaybackSessionDto(
    val mode: String,
    val url: String? = null,
    val reason: String? = null,
    val sessionId: String? = null,
)

fun decodeMovieDto(json: String): MovieDto = Json.decodeFromString(json)

fun decodeMovieList(json: String): List<MovieDto> = Json.decodeFromString(json)

fun decodePlaybackSession(json: String): PlaybackSessionDto = Json.decodeFromString(json)

fun posterLabel(movie: MovieDto): String? = movie.posterUrl

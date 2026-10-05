package tv.plix.api

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

@Serializable
data class MovieDto(
    val id: String,
    val title: String,
    val year: Int?,
    val libraryId: String,
)

fun decodeMovieDto(json: String): MovieDto = Json.decodeFromString(json)

fun decodeMovieList(json: String): List<MovieDto> = Json.decodeFromString(json)

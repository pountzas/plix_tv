package tv.plix.ui

import java.time.Instant
import java.time.YearMonth
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.util.Locale
import tv.plix.api.MemoryItemDto
import tv.plix.api.MemoryMediaKind

data class MemoryMonthSection(
    val label: String,
    val yearMonth: YearMonth?,
    val items: List<MemoryItemDto>,
)

private val monthYearFormatter =
    DateTimeFormatter.ofPattern("MMMM yyyy", Locale.US)

fun groupMemoryItemsByMonth(items: List<MemoryItemDto>): List<MemoryMonthSection> {
    val dated = mutableListOf<Pair<YearMonth, MemoryItemDto>>()
    val undated = mutableListOf<MemoryItemDto>()
    for (item in items) {
        val takenAt = item.takenAt
        val instant =
            if (takenAt.isNullOrBlank()) {
                null
            } else {
                runCatching { Instant.parse(takenAt) }.getOrNull()
            }
        if (instant == null) {
            undated += item
        } else {
            dated += YearMonth.from(instant.atZone(ZoneOffset.UTC)) to item
        }
    }
    val grouped =
        dated
            .groupBy({ it.first }, { it.second })
            .toList()
            .sortedByDescending { (month, _) -> month }
            .map { (month, monthItems) ->
                MemoryMonthSection(
                    label = monthYearFormatter.format(month),
                    yearMonth = month,
                    items = monthItems,
                )
            }
    return if (undated.isEmpty()) {
        grouped
    } else {
        grouped +
            MemoryMonthSection(
                label = "Unknown date",
                yearMonth = null,
                items = undated,
            )
    }
}

/** Memory videos use the existing playback session with a movie kind and memory item id. */
fun memoryVideoPlaybackMediaKind(): String = "movie"

fun memoryDisplayTitle(item: MemoryItemDto): String {
    val raw = item.path.substringAfterLast('/').substringAfterLast('\\')
    return raw.ifBlank { item.id }
}

fun encodePathSegment(id: String): String {
    val out = StringBuilder()
    for (byte in id.encodeToByteArray()) {
        when (byte.toInt()) {
            in 'A'.code..'Z'.code,
            in 'a'.code..'z'.code,
            in '0'.code..'9'.code,
            '-'.code,
            '_'.code,
            '.'.code,
            '~'.code,
            -> out.append(byte.toInt().toChar())
            else -> out.append(String.format(java.util.Locale.ROOT, "%%%02X", byte))
        }
    }
    return out.toString()
}

fun streamUrlPath(mediaId: String): String = "/stream/${encodePathSegment(mediaId)}"

fun memoryThumbnailRequest(
    item: MemoryItemDto,
    baseUrl: String,
    token: String,
): MoviePosterRequest? =
    moviePosterRequest(streamUrlPath(item.id), baseUrl, token)

fun isMemoryVideo(item: MemoryItemDto): Boolean = item.mediaKind == MemoryMediaKind.Video
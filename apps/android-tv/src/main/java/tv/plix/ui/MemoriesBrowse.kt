package tv.plix.ui

import tv.plix.api.MemoryItemDto
import tv.plix.api.MemoryMediaKind

data class MemoryMonthSection(
    val label: String,
    val sortKey: String?,
    val items: List<MemoryItemDto>,
)

private val monthNames =
    arrayOf(
        "January",
        "February",
        "March",
        "April",
        "May",
        "June",
        "July",
        "August",
        "September",
        "October",
        "November",
        "December",
    )

private val yearMonthPrefix = Regex("""^(\d{4})-(\d{2})""")

internal fun memoryMonthKey(takenAt: String?): String? {
    if (takenAt.isNullOrBlank()) {
        return null
    }
    val match = yearMonthPrefix.find(takenAt) ?: return null
    val month = match.groupValues[2].toIntOrNull() ?: return null
    if (month !in 1..12) {
        return null
    }
    return "${match.groupValues[1]}-${match.groupValues[2]}"
}

internal fun memoryMonthLabel(yearMonthKey: String): String {
    val parts = yearMonthKey.split("-")
    val year = parts[0]
    val month = parts[1].toInt()
    return "${monthNames[month - 1]} $year"
}

fun groupMemoryItemsByMonth(items: List<MemoryItemDto>): List<MemoryMonthSection> {
    val dated = mutableListOf<Pair<String, MemoryItemDto>>()
    val undated = mutableListOf<MemoryItemDto>()
    for (item in items) {
        val key = memoryMonthKey(item.takenAt)
        if (key == null) {
            undated += item
        } else {
            dated += key to item
        }
    }
    val grouped =
        dated
            .groupBy({ it.first }, { it.second })
            .toList()
            .sortedByDescending { (month, _) -> month }
            .map { (month, monthItems) ->
                MemoryMonthSection(
                    label = memoryMonthLabel(month),
                    sortKey = month,
                    items = monthItems,
                )
            }
    return if (undated.isEmpty()) {
        grouped
    } else {
        grouped +
            MemoryMonthSection(
                label = "Unknown date",
                sortKey = null,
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
            else -> out.append(String.format(java.util.Locale.ROOT, "%%%02X", byte.toInt() and 0xFF))
        }
    }
    return out.toString()
}

fun streamUrlPath(mediaId: String): String = "/stream/${encodePathSegment(mediaId)}"

fun memoryThumbnailPath(mediaId: String, sizePx: Int = 256): String =
    "/thumbnails/${encodePathSegment(mediaId)}?size=$sizePx"

fun memoryThumbnailRequest(
    item: MemoryItemDto,
    baseUrl: String,
    token: String,
): MoviePosterRequest? {
    if (isMemoryVideo(item)) {
        return null
    }
    return moviePosterRequest(memoryThumbnailPath(item.id), baseUrl, token)
}

fun isMemoryVideo(item: MemoryItemDto): Boolean = item.mediaKind == MemoryMediaKind.Video
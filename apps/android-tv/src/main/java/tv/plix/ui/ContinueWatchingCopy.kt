package tv.plix.ui

import tv.plix.api.ContinueWatchingItemDto

fun continueWatchingCardTitle(item: ContinueWatchingItemDto): String {
    if (item.mediaKind == "episode" && item.showTitle != null) {
        val code =
            if (item.seasonNumber != null && item.episodeNumber != null) {
                "S${item.seasonNumber} E${item.episodeNumber}"
            } else {
                item.title
            }
        return "${item.showTitle} · $code"
    }
    return item.title
}

fun continueWatchingResumeTitle(item: ContinueWatchingItemDto): String =
    if (item.mediaKind == "episode") {
        item.showTitle ?: item.title
    } else {
        item.title
    }

fun continueWatchingCardSubtitle(
    item: ContinueWatchingItemDto,
    movieYearById: Map<String, Int?>,
): String {
    if (item.mediaKind == "episode") {
        val titlePart = item.title.takeIf { it.isNotBlank() }?.let { " · '$it'" }.orEmpty()
        if (item.progressMode == "opened") {
            return titlePart
        }
        val left = continueWatchingTimeLeftMs(item.positionMs ?: 0L, item.durationMs)
        val timePart =
            if (left != null) {
                " · ${formatPlaybackClock(left)} left"
            } else {
                ""
            }
        return titlePart + timePart
    }
    val year = movieYearById[item.mediaId]
    val yearPart = if (year != null) " · $year" else ""
    val pos = item.positionMs
    if (pos == null || item.progressMode == "opened") {
        return yearPart.trimStart(' ', '·')
    }
    return "$yearPart · resume ${formatPlaybackClock(pos)}"
}

fun continueWatchingProgressFraction(item: ContinueWatchingItemDto): Float? {
    if (item.progressMode == "opened") {
        return null
    }
    val position = item.positionMs ?: return null
    return progressFraction(position, item.durationMs)
}

fun continueWatchingTimeLeftMs(positionMs: Long, durationMs: Long?): Long? {
    if (durationMs == null || durationMs <= 0L) {
        return null
    }
    return (durationMs - positionMs).coerceAtLeast(0L)
}

fun progressFraction(positionMs: Long, durationMs: Long?): Float? {
    if (durationMs == null || durationMs <= 0L) {
        return null
    }
    val raw = positionMs.toDouble() / durationMs.toDouble()
    return when {
        raw < 0 -> 0f
        raw > 1 -> 1f
        else -> raw.toFloat()
    }
}

fun showsSeasonLabel(seasonCount: Int): String {
    if (seasonCount <= 0) {
        return ""
    }
    if (seasonCount == 1) {
        return "1 season"
    }
    return "$seasonCount seasons"
}

fun formatPlaybackClock(ms: Long): String {
    val totalSec = ms / 1000
    val hours = totalSec / 3600
    val minutes = (totalSec % 3600) / 60
    val seconds = totalSec % 60
    return if (hours > 0) {
        "${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}"
    } else {
        "${minutes}:${seconds.toString().padStart(2, '0')}"
    }
}
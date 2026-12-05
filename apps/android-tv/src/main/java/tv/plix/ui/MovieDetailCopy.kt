package tv.plix.ui

import tv.plix.api.AudioTrackDto
import tv.plix.api.MovieDetailDto
import tv.plix.api.SubtitleTrackDto
import tv.plix.api.VideoSummaryDto

fun formatDurationShort(ms: Long?): String? {
    if (ms == null || ms <= 0L) {
        return null
    }
    val totalMinutes = ((ms + 30_000) / 60_000).toInt()
    val hours = totalMinutes / 60
    val minutes = totalMinutes % 60
    return when {
        hours > 0 && minutes > 0 -> "${hours}h ${minutes}m"
        hours > 0 -> "${hours}h"
        else -> "${minutes}m"
    }
}

fun formatVideoCodecLabel(codec: String?): String? {
    val trimmed = codec?.trim().orEmpty()
    if (trimmed.isEmpty()) {
        return null
    }
    return when (trimmed.lowercase()) {
        "h264", "avc" -> "H.264"
        "hevc", "h265" -> "H.265"
        else -> trimmed.uppercase()
    }
}

fun formatVideoResolutionLabel(height: Int?): String? {
    if (height == null || height <= 0) {
        return null
    }
    return when {
        height >= 2160 -> "4K"
        height >= 1440 -> "1440p"
        height >= 1080 -> "1080p"
        height >= 720 -> "720p"
        height >= 480 -> "480p"
        else -> "${height}p"
    }
}

fun formatStreamLanguage(language: String?): String? {
    val trimmed = language?.trim().orEmpty()
    if (trimmed.isEmpty()) {
        return null
    }
    val code = trimmed.lowercase()
    return when {
        code == "eng" || code.startsWith("en") -> "English"
        code == "ell" || code == "el" || code.startsWith("el") -> "Greek"
        else -> trimmed
    }
}

fun formatAudioSurroundLayout(channels: Int?): String? {
    if (channels == null || channels <= 0) {
        return null
    }
    return when (channels) {
        1 -> "1.0"
        2 -> "2.0"
        6 -> "5.1"
        8 -> "7.1"
        else -> "$channels.0"
    }
}

fun formatAudioChannelCount(channels: Int?): String? {
    if (channels == null || channels <= 0) {
        return null
    }
    return "$channels ch"
}

fun formatAudioChipLabel(track: AudioTrackDto): String? {
    val layout = formatAudioSurroundLayout(track.channels)
    val codec = formatVideoCodecLabel(track.codec)
    return when {
        codec != null && layout != null -> "$codec $layout"
        codec != null -> codec
        else -> layout
    }
}

fun formatMovieHeaderMeta(year: Int?, durationMs: Long?): String {
    val parts = mutableListOf<String>()
    if (year != null) {
        parts.add(year.toString())
    }
    formatDurationShort(durationMs)?.let { parts.add(it) }
    return parts.joinToString(" · ")
}

fun formatMovieDetailChips(
    video: VideoSummaryDto?,
    primaryAudio: AudioTrackDto?,
): List<String> {
    val chips = mutableListOf<String>()
    formatVideoResolutionLabel(video?.height)?.let { chips.add(it) }
    formatVideoCodecLabel(video?.codec)?.let { chips.add(it) }
    if (primaryAudio != null) {
        formatAudioChipLabel(primaryAudio)?.let { chips.add(it) }
    }
    return chips
}

fun formatVideoFileLine(video: VideoSummaryDto?): String? {
    if (video == null) {
        return null
    }
    val codec = formatVideoCodecLabel(video.codec)
    val hasWidth = video.width != null && video.width > 0
    val hasHeight = video.height != null && video.height > 0
    return when {
        codec != null && hasWidth && hasHeight -> "$codec · ${video.width}×${video.height}"
        codec != null -> codec
        hasWidth && hasHeight -> "${video.width}×${video.height}"
        else -> null
    }
}

fun formatAudioFileLine(track: AudioTrackDto?): String? {
    if (track == null) {
        return null
    }
    val parts = mutableListOf<String>()
    formatStreamLanguage(track.language)?.let { parts.add(it) }
    formatVideoCodecLabel(track.codec)?.let { parts.add(it) }
    formatAudioChannelCount(track.channels)?.let { parts.add(it) }
    return parts.takeIf { it.isNotEmpty() }?.joinToString(" · ")
}

fun formatSubtitleLanguages(tracks: List<SubtitleTrackDto>): String? {
    if (tracks.isEmpty()) {
        return null
    }
    val labels =
        tracks
            .mapNotNull { formatStreamLanguage(it.language) }
            .distinct()
    return labels.takeIf { it.isNotEmpty() }?.joinToString(", ")
}

fun shouldShowMovieResume(progressMs: Long?): Boolean =
    progressMs != null && progressMs > 0L

fun movieResumeButtonLabel(progressMs: Long): String =
    "Resume from ${formatPlaybackClock(progressMs)}"

fun movieStartPositionMs(detail: MovieDetailDto, fromStart: Boolean): Long {
    if (fromStart || detail.watched) {
        return 0L
    }
    return detail.progressMs?.coerceAtLeast(0L) ?: 0L
}
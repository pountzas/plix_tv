package tv.plix.playback

import tv.plix.api.MediaVersionDto
import tv.plix.capabilities.ReportedCapabilities

fun shouldShowMovieVersionPicker(versions: List<MediaVersionDto>): Boolean = versions.size > 1

fun maxDirectPlayHeight(caps: ReportedCapabilities): Int =
    if (caps.video.contains("hevc")) 2_160 else 1_080

fun pickDefaultMovieVersionId(
    versions: List<MediaVersionDto>,
    caps: ReportedCapabilities,
): String? {
    if (versions.isEmpty()) {
        return null
    }
    val directPlayCap = maxDirectPlayHeight(caps)
    val directPlay =
        versions.filter { version ->
            (version.height ?: 0) <= directPlayCap
        }
    val pool = directPlay.ifEmpty { versions }
    return pool.maxByOrNull { it.height ?: 0 }?.id
}

fun moviePlaybackMediaId(
    catalogId: String,
    versions: List<MediaVersionDto>,
    selectedVersionId: String?,
    caps: ReportedCapabilities,
): String =
    when {
        versions.isEmpty() -> catalogId
        versions.size == 1 -> versions.first().id
        else -> {
            val selected = selectedVersionId
            if (selected != null && versions.any { it.id == selected }) {
                selected
            } else {
                pickDefaultMovieVersionId(versions, caps) ?: catalogId
            }
        }
    }

fun mediaVersionDisplayLabel(version: MediaVersionDto): String {
    val edition = version.edition?.trim().orEmpty().takeIf { it.isNotEmpty() }
    val height = version.height
    return if (edition != null && height != null) {
        "${height}p · $edition"
    } else {
        version.label
    }
}

fun formatMovieVersionRowLabel(
    version: MediaVersionDto,
    isDefault: Boolean,
): String {
    val base = mediaVersionDisplayLabel(version)
    if (!isDefault) {
        return base
    }
    return "$base · Default"
}
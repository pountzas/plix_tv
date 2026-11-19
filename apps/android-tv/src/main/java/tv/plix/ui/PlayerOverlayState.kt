package tv.plix.ui

import tv.plix.player.MediaPlayer

const val PLAYER_OVERLAY_AUTO_HIDE_MS = 5_000L
const val PLAYER_OVERLAY_SEEK_STEP_MS = 10_000L

data class OverlayVisibilityState(val visible: Boolean)

sealed interface OverlayVisibilityEvent {
    data object Show : OverlayVisibilityEvent

    data object Hide : OverlayVisibilityEvent

    /** D-pad center/up or a transport key while the overlay is hidden. */
    data object UserInteraction : OverlayVisibilityEvent
}

fun reduceOverlayVisibility(
    state: OverlayVisibilityState,
    event: OverlayVisibilityEvent,
): OverlayVisibilityState =
    when (event) {
        OverlayVisibilityEvent.Show,
        OverlayVisibilityEvent.UserInteraction,
        -> OverlayVisibilityState(visible = true)
        OverlayVisibilityEvent.Hide -> OverlayVisibilityState(visible = false)
    }

fun clampSeekPosition(positionMs: Long, deltaMs: Long, durationMs: Long): Long {
    val target = positionMs + deltaMs
    val upperBound = if (durationMs > 0L) durationMs else Long.MAX_VALUE
    return target.coerceIn(0L, upperBound)
}

fun formatPlayerTimestamp(positionMs: Long): String {
    val totalSeconds = (positionMs.coerceAtLeast(0L)) / 1_000
    val hours = totalSeconds / 3_600
    val minutes = (totalSeconds % 3_600) / 60
    val seconds = totalSeconds % 60
    return if (hours > 0) {
        "$hours:${minutes.toPadded()}:${seconds.toPadded()}"
    } else {
        "${minutes}:${seconds.toPadded()}"
    }
}

private fun Long.toPadded(): String = toString().padStart(2, '0')

fun playbackModeLabel(jsonMode: String): String =
    when (jsonMode) {
        "direct_play" -> "Direct play"
        "transcode" -> "Transcode"
        "remux" -> "Remux"
        "unavailable" -> "Unavailable"
        else -> jsonMode.replace('_', ' ').replaceFirstChar { it.titlecase() }
    }

fun buildPlayerHeader(title: String?, playbackMode: String?): String {
    val parts = buildList {
        title?.trim()?.takeIf { it.isNotEmpty() }?.let { add(it) }
        playbackMode?.trim()?.takeIf { it.isNotEmpty() }?.let { add(it) }
    }
    return parts.joinToString(separator = " · ")
}

class PlayerOverlayControls(private val player: MediaPlayer) {
    fun seekBackTenSeconds(positionMs: Long, durationMs: Long) {
        player.seekMs(
            clampSeekPosition(
                positionMs = positionMs,
                deltaMs = -PLAYER_OVERLAY_SEEK_STEP_MS,
                durationMs = durationMs,
            ),
        )
    }

    fun seekForwardTenSeconds(positionMs: Long, durationMs: Long) {
        player.seekMs(
            clampSeekPosition(
                positionMs = positionMs,
                deltaMs = PLAYER_OVERLAY_SEEK_STEP_MS,
                durationMs = durationMs,
            ),
        )
    }

    fun togglePlayPause(isPlaying: Boolean) {
        if (isPlaying) {
            player.pause()
        } else {
            player.resume()
        }
    }
}
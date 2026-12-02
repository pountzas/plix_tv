package tv.plix.ui

import android.view.KeyEvent
import tv.plix.player.MediaPlayer
import tv.plix.player.PlayerAudioTrack
import tv.plix.player.PlayerSubtitleTrack
import tv.plix.player.cycleAudioTrack
import tv.plix.player.cycleSubtitleTrack

enum class PlayerKeyAction {
    ShowOverlay,
    SeekBack,
    SeekForward,
    TogglePlayPause,
    Play,
    Pause,
    CycleAudio,
    CycleSubtitles,
    PlayNextEpisode,
}

fun playerKeyAction(keyCode: Int): PlayerKeyAction? =
    when (keyCode) {
        KeyEvent.KEYCODE_DPAD_CENTER,
        KeyEvent.KEYCODE_DPAD_UP,
        -> PlayerKeyAction.ShowOverlay
        KeyEvent.KEYCODE_DPAD_LEFT,
        KeyEvent.KEYCODE_MEDIA_REWIND,
        -> PlayerKeyAction.SeekBack
        KeyEvent.KEYCODE_DPAD_RIGHT,
        KeyEvent.KEYCODE_MEDIA_FAST_FORWARD,
        -> PlayerKeyAction.SeekForward
        KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE,
        KeyEvent.KEYCODE_SPACE,
        -> PlayerKeyAction.TogglePlayPause
        KeyEvent.KEYCODE_MEDIA_PLAY -> PlayerKeyAction.Play
        KeyEvent.KEYCODE_MEDIA_PAUSE -> PlayerKeyAction.Pause
        KeyEvent.KEYCODE_MEDIA_AUDIO_TRACK -> PlayerKeyAction.CycleAudio
        KeyEvent.KEYCODE_CAPTIONS -> PlayerKeyAction.CycleSubtitles
        KeyEvent.KEYCODE_MEDIA_NEXT -> PlayerKeyAction.PlayNextEpisode
        else -> null
    }

const val CAST_PLAYER_TITLE = "Play on TV"

fun playbackModeJsonFromStreamUrl(url: String): String =
    if (url.contains("/transcode/") || url.endsWith(".m3u8")) {
        "transcode"
    } else {
        "direct_play"
    }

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

enum class PlayerSideSheet {
    None,
    Audio,
    Subtitles,
}

sealed interface SideSheetKeyEffect {
    data class Navigate(val focusIndex: Int) : SideSheetKeyEffect

    data object Close : SideSheetKeyEffect

    data object Confirm : SideSheetKeyEffect

    data class Consume(val focusIndex: Int) : SideSheetKeyEffect
}

private fun sideSheetMaxIndex(
    sheet: PlayerSideSheet,
    audioCount: Int,
    subtitleCount: Int,
): Int =
    when (sheet) {
        PlayerSideSheet.Audio -> (audioCount - 1).coerceAtLeast(0)
        PlayerSideSheet.Subtitles -> subtitleCount.coerceAtLeast(0)
        PlayerSideSheet.None -> 0
    }

fun reduceSideSheetKey(
    sheet: PlayerSideSheet,
    focusIndex: Int,
    keyCode: Int,
    audioCount: Int,
    subtitleCount: Int,
): SideSheetKeyEffect {
    if (sheet == PlayerSideSheet.None) {
        return SideSheetKeyEffect.Consume(focusIndex)
    }
    return when (keyCode) {
        KeyEvent.KEYCODE_BACK,
        KeyEvent.KEYCODE_ESCAPE,
        -> SideSheetKeyEffect.Close
        KeyEvent.KEYCODE_DPAD_UP -> {
            SideSheetKeyEffect.Navigate(focusIndex = (focusIndex - 1).coerceAtLeast(0))
        }
        KeyEvent.KEYCODE_DPAD_DOWN -> {
            val max = sideSheetMaxIndex(sheet, audioCount, subtitleCount)
            SideSheetKeyEffect.Navigate(focusIndex = (focusIndex + 1).coerceAtMost(max))
        }
        KeyEvent.KEYCODE_DPAD_CENTER,
        KeyEvent.KEYCODE_ENTER,
        -> SideSheetKeyEffect.Confirm
        else -> SideSheetKeyEffect.Consume(focusIndex)
    }
}

enum class PlayerOverlayFocus {
    Transport,
    Audio,
    Subtitles,
    NextEpisode,
}

data class PlayerOverlayFocusOptions(
    val audioAvailable: Boolean,
    val subtitlesAvailable: Boolean,
    val nextEpisodeAvailable: Boolean,
)

sealed interface PlayerOverlayKeyEffect {
    data class Navigate(val focus: PlayerOverlayFocus) : PlayerOverlayKeyEffect

    data object ActivateAudio : PlayerOverlayKeyEffect

    data object ActivateSubtitles : PlayerOverlayKeyEffect

    data object ActivateNextEpisode : PlayerOverlayKeyEffect
}

fun coerceOverlayFocus(
    focus: PlayerOverlayFocus,
    options: PlayerOverlayFocusOptions,
): PlayerOverlayFocus {
    val order = overlayFocusOrder(options)
    return if (focus in order) {
        focus
    } else {
        PlayerOverlayFocus.Transport
    }
}

fun overlayFocusOrder(options: PlayerOverlayFocusOptions): List<PlayerOverlayFocus> =
    buildList {
        add(PlayerOverlayFocus.Transport)
        if (options.audioAvailable) {
            add(PlayerOverlayFocus.Audio)
        }
        if (options.subtitlesAvailable) {
            add(PlayerOverlayFocus.Subtitles)
        }
        if (options.nextEpisodeAvailable) {
            add(PlayerOverlayFocus.NextEpisode)
        }
    }

fun reducePlayerOverlayKey(
    focus: PlayerOverlayFocus,
    keyCode: Int,
    options: PlayerOverlayFocusOptions,
): PlayerOverlayKeyEffect? {
    val order = overlayFocusOrder(options)
    val index = order.indexOf(focus)
    if (index < 0) {
        return null
    }
    return when (keyCode) {
        KeyEvent.KEYCODE_DPAD_CENTER,
        KeyEvent.KEYCODE_ENTER,
        -> {
            when (focus) {
                PlayerOverlayFocus.Audio -> PlayerOverlayKeyEffect.ActivateAudio
                PlayerOverlayFocus.Subtitles -> PlayerOverlayKeyEffect.ActivateSubtitles
                PlayerOverlayFocus.NextEpisode -> PlayerOverlayKeyEffect.ActivateNextEpisode
                PlayerOverlayFocus.Transport -> null
            }
        }
        KeyEvent.KEYCODE_DPAD_DOWN -> {
            if (focus != PlayerOverlayFocus.Transport) {
                return null
            }
            val next = order.getOrNull(1) ?: return null
            PlayerOverlayKeyEffect.Navigate(next)
        }
        KeyEvent.KEYCODE_DPAD_RIGHT -> {
            when (focus) {
                PlayerOverlayFocus.Transport,
                PlayerOverlayFocus.NextEpisode,
                -> null
                else -> {
                    val next = order.getOrNull(index + 1) ?: return null
                    PlayerOverlayKeyEffect.Navigate(next)
                }
            }
        }
        KeyEvent.KEYCODE_DPAD_LEFT -> {
            when (focus) {
                PlayerOverlayFocus.Transport,
                PlayerOverlayFocus.Audio,
                -> null
                else -> {
                    val previous = order.getOrNull(index - 1) ?: return null
                    PlayerOverlayKeyEffect.Navigate(previous)
                }
            }
        }
        KeyEvent.KEYCODE_DPAD_UP -> {
            if (focus == PlayerOverlayFocus.Transport) {
                null
            } else {
                PlayerOverlayKeyEffect.Navigate(PlayerOverlayFocus.Transport)
            }
        }
        else -> null
    }
}

fun overlayAutoHideBlocked(sideSheet: PlayerSideSheet): Boolean = sideSheet != PlayerSideSheet.None

class PlayerTrackControls(private val player: MediaPlayer) {
    fun cycleAudio(): PlayerAudioTrack? {
        val tracks = player.availableAudioTracks()
        if (tracks.isEmpty()) {
            return null
        }
        val next = cycleAudioTrack(tracks, player.selectedAudioTrack()) ?: return null
        player.setAudioTrack(next)
        return next
    }

    fun cycleSubtitles(): PlayerSubtitleTrack? {
        val tracks = player.availableSubtitleTracks()
        if (tracks.isEmpty()) {
            player.setSubtitleTrack(null)
            return null
        }
        val next = cycleSubtitleTrack(tracks, player.selectedSubtitleTrack())
        player.setSubtitleTrack(next)
        return next
    }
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
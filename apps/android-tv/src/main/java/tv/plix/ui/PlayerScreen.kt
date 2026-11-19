package tv.plix.ui

import android.view.KeyEvent
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.media3.common.Player
import androidx.media3.ui.compose.PlayerSurface
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import tv.plix.player.MediaPlayer

/**
 * Compose for TV playback via Media3 [PlayerSurface] with an auto-hiding overlay.
 *
 * Docs:
 * - https://developer.android.com/media/media3/ui/androidtv
 * - https://developer.android.com/media/media3/ui/surface
 */
@Composable
fun PlayerScreen(
    player: Player,
    mediaPlayer: MediaPlayer,
    readPositionMs: () -> Long,
    readDurationMs: () -> Long,
    header: String,
    modifier: Modifier = Modifier,
) {
    val overlayControls = remember(mediaPlayer) { PlayerOverlayControls(mediaPlayer) }
    var overlayState by remember { mutableStateOf(OverlayVisibilityState(visible = false)) }
    var hideGeneration by remember { mutableIntStateOf(0) }
    var positionMs by remember { mutableLongStateOf(0L) }
    var durationMs by remember { mutableLongStateOf(0L) }
    var isPlaying by remember { mutableStateOf(player.isPlaying) }

    fun showOverlay() {
        overlayState = reduceOverlayVisibility(overlayState, OverlayVisibilityEvent.Show)
        hideGeneration += 1
    }

    fun onTransportUsed() {
        showOverlay()
    }

    LaunchedEffect(hideGeneration, overlayState.visible) {
        if (!overlayState.visible) {
            return@LaunchedEffect
        }
        delay(PLAYER_OVERLAY_AUTO_HIDE_MS)
        overlayState = reduceOverlayVisibility(overlayState, OverlayVisibilityEvent.Hide)
    }

    LaunchedEffect(player) {
        while (isActive) {
            positionMs = readPositionMs()
            durationMs = readDurationMs()
            isPlaying = player.isPlaying
            delay(500)
        }
    }

    Box(
        modifier =
            modifier
                .fillMaxSize()
                .onPreviewKeyEvent { event ->
                    if (event.nativeKeyEvent.action != KeyEvent.ACTION_DOWN) {
                        return@onPreviewKeyEvent false
                    }
                    when (event.nativeKeyEvent.keyCode) {
                        KeyEvent.KEYCODE_DPAD_CENTER,
                        KeyEvent.KEYCODE_DPAD_UP,
                        -> {
                            overlayState =
                                reduceOverlayVisibility(overlayState, OverlayVisibilityEvent.UserInteraction)
                            hideGeneration += 1
                            true
                        }
                        KeyEvent.KEYCODE_DPAD_LEFT,
                        KeyEvent.KEYCODE_MEDIA_REWIND,
                        -> {
                            onTransportUsed()
                            overlayControls.seekBackTenSeconds(positionMs, durationMs)
                            true
                        }
                        KeyEvent.KEYCODE_DPAD_RIGHT,
                        KeyEvent.KEYCODE_MEDIA_FAST_FORWARD,
                        -> {
                            onTransportUsed()
                            overlayControls.seekForwardTenSeconds(positionMs, durationMs)
                            true
                        }
                        KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE,
                        KeyEvent.KEYCODE_SPACE,
                        -> {
                            onTransportUsed()
                            overlayControls.togglePlayPause(isPlaying)
                            true
                        }
                        else -> false
                    }
                },
    ) {
        PlayerSurface(
            player = player,
            modifier = Modifier.fillMaxSize(),
        )
        PlayerOverlay(
            visible = overlayState.visible,
            header = header,
            positionMs = positionMs,
            durationMs = durationMs,
            isPlaying = isPlaying,
        )
    }
}
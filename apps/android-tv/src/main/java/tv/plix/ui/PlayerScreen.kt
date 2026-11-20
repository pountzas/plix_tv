package tv.plix.ui

import android.view.KeyEvent
import androidx.compose.foundation.focusable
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
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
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
@androidx.media3.common.util.UnstableApi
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
    val focusRequester = remember { FocusRequester() }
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

    LaunchedEffect(Unit) {
        focusRequester.requestFocus()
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
                .focusRequester(focusRequester)
                .focusable()
                .onPreviewKeyEvent { event ->
                    if (event.nativeKeyEvent.action != KeyEvent.ACTION_DOWN) {
                        return@onPreviewKeyEvent false
                    }
                    when (playerKeyAction(event.nativeKeyEvent.keyCode)) {
                        PlayerKeyAction.ShowOverlay -> {
                            overlayState =
                                reduceOverlayVisibility(overlayState, OverlayVisibilityEvent.UserInteraction)
                            hideGeneration += 1
                            true
                        }
                        PlayerKeyAction.SeekBack -> {
                            onTransportUsed()
                            overlayControls.seekBackTenSeconds(readPositionMs(), readDurationMs())
                            true
                        }
                        PlayerKeyAction.SeekForward -> {
                            onTransportUsed()
                            overlayControls.seekForwardTenSeconds(readPositionMs(), readDurationMs())
                            true
                        }
                        PlayerKeyAction.TogglePlayPause -> {
                            onTransportUsed()
                            overlayControls.togglePlayPause(player.isPlaying)
                            true
                        }
                        PlayerKeyAction.Play -> {
                            onTransportUsed()
                            mediaPlayer.resume()
                            true
                        }
                        PlayerKeyAction.Pause -> {
                            onTransportUsed()
                            mediaPlayer.pause()
                            true
                        }
                        null -> false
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
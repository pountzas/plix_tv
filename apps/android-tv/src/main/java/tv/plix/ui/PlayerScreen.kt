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
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.media3.common.Player
import androidx.media3.ui.compose.PlayerSurface
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import tv.plix.api.EpisodeDto
import tv.plix.player.MediaPlayer
import tv.plix.player.PlayerAudioTrack
import tv.plix.player.PlayerSubtitleTrack
import tv.plix.player.directPlayTracksEnabled
import tv.plix.player.formatAudioPickerLabel
import tv.plix.player.formatAudioTrackButton
import tv.plix.player.formatSubtitlePickerLabel
import tv.plix.player.formatSubtitleTrackButton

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
    streamUrl: String,
    nextEpisode: EpisodeDto? = null,
    onPlayNextEpisode: (() -> Unit)? = null,
    errorMessage: String? = null,
    modifier: Modifier = Modifier,
) {
    val overlayControls = remember(mediaPlayer) { PlayerOverlayControls(mediaPlayer) }
    val trackControls = remember(mediaPlayer) { PlayerTrackControls(mediaPlayer) }
    val focusRequester = remember { FocusRequester() }
    val trackPickerEnabled = remember(streamUrl) { directPlayTracksEnabled(streamUrl) }
    var overlayState by remember { mutableStateOf(OverlayVisibilityState(visible = false)) }
    var hideGeneration by remember { mutableIntStateOf(0) }
    var positionMs by remember { mutableLongStateOf(0L) }
    var durationMs by remember { mutableLongStateOf(0L) }
    var isPlaying by remember { mutableStateOf(player.isPlaying) }
    var selectedAudio by remember { mutableStateOf<PlayerAudioTrack?>(null) }
    var selectedSubtitle by remember { mutableStateOf<PlayerSubtitleTrack?>(null) }
    var audioTracks by remember { mutableStateOf<List<PlayerAudioTrack>>(emptyList()) }
    var subtitleTracks by remember { mutableStateOf<List<PlayerSubtitleTrack>>(emptyList()) }
    var sideSheet by remember { mutableStateOf(PlayerSideSheet.None) }
    var sheetFocusIndex by remember { mutableIntStateOf(0) }
    var overlayFocus by remember { mutableStateOf(PlayerOverlayFocus.Transport) }

    val nextEpisodeVisible = shouldShowNextEpisodeButton(nextEpisode) && onPlayNextEpisode != null
    val focusOptions =
        remember(trackPickerEnabled, audioTracks, subtitleTracks, nextEpisodeVisible) {
            PlayerOverlayFocusOptions(
                audioAvailable = trackPickerEnabled && audioTracks.isNotEmpty(),
                subtitlesAvailable = trackPickerEnabled,
                nextEpisodeAvailable = nextEpisodeVisible,
            )
        }

    fun showOverlay() {
        overlayState = reduceOverlayVisibility(overlayState, OverlayVisibilityEvent.Show)
        hideGeneration += 1
    }

    fun onTransportUsed() {
        showOverlay()
    }

    fun closeSideSheet() {
        sideSheet = PlayerSideSheet.None
    }

    fun openSideSheet(sheet: PlayerSideSheet) {
        sideSheet = sheet
        sheetFocusIndex =
            when (sheet) {
                PlayerSideSheet.Audio ->
                    audioTracks.indexOfFirst { it.id == selectedAudio?.id }.coerceAtLeast(0)
                PlayerSideSheet.Subtitles -> {
                    val activeSubtitle = selectedSubtitle
                    if (activeSubtitle == null) {
                        0
                    } else {
                        subtitleTracks.indexOfFirst { it.id == activeSubtitle.id } + 1
                    }
                }
                PlayerSideSheet.None -> 0
            }
        showOverlay()
    }

    fun applySideSheetSelection() {
        when (sideSheet) {
            PlayerSideSheet.Audio -> {
                audioTracks.getOrNull(sheetFocusIndex)?.let { mediaPlayer.setAudioTrack(it) }
            }
            PlayerSideSheet.Subtitles -> {
                if (sheetFocusIndex == 0) {
                    mediaPlayer.setSubtitleTrack(null)
                } else {
                    subtitleTracks.getOrNull(sheetFocusIndex - 1)?.let { mediaPlayer.setSubtitleTrack(it) }
                }
            }
            PlayerSideSheet.None -> Unit
        }
        closeSideSheet()
    }

    fun activateAudioPicker() {
        if (!trackPickerEnabled || audioTracks.isEmpty()) {
            return
        }
        if (audioTracks.size > 1) {
            openSideSheet(PlayerSideSheet.Audio)
        } else {
            onTransportUsed()
            trackControls.cycleAudio()
        }
    }

    fun activateSubtitlePicker() {
        if (!trackPickerEnabled) {
            return
        }
        if (subtitleTracks.size > 1) {
            openSideSheet(PlayerSideSheet.Subtitles)
        } else {
            onTransportUsed()
            trackControls.cycleSubtitles()
        }
    }

    fun activateNextEpisode() {
        if (nextEpisode == null || onPlayNextEpisode == null) {
            return
        }
        onTransportUsed()
        onPlayNextEpisode()
    }

    fun handleSideSheetKey(keyCode: Int): Boolean {
        if (sideSheet == PlayerSideSheet.None) {
            return false
        }
        val effect =
            reduceSideSheetKey(
                sheet = sideSheet,
                focusIndex = sheetFocusIndex,
                keyCode = keyCode,
                audioCount = audioTracks.size,
                subtitleCount = subtitleTracks.size,
            )
        when (effect) {
            SideSheetKeyEffect.Close -> closeSideSheet()
            SideSheetKeyEffect.Confirm -> applySideSheetSelection()
            is SideSheetKeyEffect.Navigate -> {
                sheetFocusIndex = effect.focusIndex
                showOverlay()
            }
            is SideSheetKeyEffect.Consume -> Unit
        }
        return true
    }

    fun handleOverlayFocusKey(keyCode: Int): Boolean {
        if (!overlayState.visible || sideSheet != PlayerSideSheet.None) {
            return false
        }
        when (
            val effect =
                reducePlayerOverlayKey(
                    focus = overlayFocus,
                    keyCode = keyCode,
                    options = focusOptions,
                )
        ) {
            null -> return false
            is PlayerOverlayKeyEffect.Navigate -> {
                overlayFocus = effect.focus
                onTransportUsed()
                return true
            }
            PlayerOverlayKeyEffect.ActivateAudio -> {
                overlayFocus = PlayerOverlayFocus.Audio
                activateAudioPicker()
                return true
            }
            PlayerOverlayKeyEffect.ActivateSubtitles -> {
                overlayFocus = PlayerOverlayFocus.Subtitles
                activateSubtitlePicker()
                return true
            }
            PlayerOverlayKeyEffect.ActivateNextEpisode -> {
                overlayFocus = PlayerOverlayFocus.NextEpisode
                activateNextEpisode()
                return true
            }
        }
    }

    LaunchedEffect(Unit) {
        focusRequester.requestFocus()
    }

    LaunchedEffect(errorMessage) {
        if (!errorMessage.isNullOrBlank()) {
            showOverlay()
        }
    }

    LaunchedEffect(overlayState.visible) {
        if (!overlayState.visible) {
            overlayFocus = PlayerOverlayFocus.Transport
        }
    }

    LaunchedEffect(focusOptions) {
        overlayFocus = coerceOverlayFocus(overlayFocus, focusOptions)
    }

    val effectiveOverlayFocus = coerceOverlayFocus(overlayFocus, focusOptions)

    LaunchedEffect(hideGeneration, overlayState.visible, sideSheet) {
        if (!overlayState.visible) {
            closeSideSheet()
            return@LaunchedEffect
        }
        if (overlayAutoHideBlocked(sideSheet)) {
            return@LaunchedEffect
        }
        delay(PLAYER_OVERLAY_AUTO_HIDE_MS)
        overlayState = reduceOverlayVisibility(overlayState, OverlayVisibilityEvent.Hide)
    }

    LaunchedEffect(player, trackPickerEnabled) {
        while (isActive) {
            positionMs = readPositionMs()
            durationMs = readDurationMs()
            isPlaying = player.isPlaying
            if (trackPickerEnabled) {
                audioTracks = mediaPlayer.availableAudioTracks()
                subtitleTracks = mediaPlayer.availableSubtitleTracks()
                selectedAudio = mediaPlayer.selectedAudioTrack()
                selectedSubtitle = mediaPlayer.selectedSubtitleTrack()
            } else {
                audioTracks = emptyList()
                subtitleTracks = emptyList()
                selectedAudio = null
                selectedSubtitle = null
            }
            delay(500)
        }
    }

    val nextEpisodeLabel =
        if (nextEpisodeVisible && nextEpisode != null) {
            formatNextEpisodeButtonLabel(nextEpisode)
        } else {
            null
        }

    val audioLabel =
        if (trackPickerEnabled && audioTracks.isNotEmpty()) {
            formatAudioTrackButton(selectedAudio)
        } else {
            null
        }
    val subtitleLabel =
        if (trackPickerEnabled) {
            formatSubtitleTrackButton(selectedSubtitle)
        } else {
            null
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
                    val keyCode = event.nativeKeyEvent.keyCode
                    if (handleSideSheetKey(keyCode)) {
                        return@onPreviewKeyEvent true
                    }
                    if (handleOverlayFocusKey(keyCode)) {
                        return@onPreviewKeyEvent true
                    }
                    when (playerKeyAction(keyCode)) {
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
                        PlayerKeyAction.CycleAudio -> {
                            if (!overlayState.visible || !trackPickerEnabled || audioTracks.isEmpty()) {
                                return@onPreviewKeyEvent false
                            }
                            overlayFocus = PlayerOverlayFocus.Audio
                            activateAudioPicker()
                            true
                        }
                        PlayerKeyAction.CycleSubtitles -> {
                            if (!overlayState.visible || !trackPickerEnabled) {
                                return@onPreviewKeyEvent false
                            }
                            overlayFocus = PlayerOverlayFocus.Subtitles
                            activateSubtitlePicker()
                            true
                        }
                        PlayerKeyAction.PlayNextEpisode -> {
                            if (!overlayState.visible || !nextEpisodeVisible) {
                                return@onPreviewKeyEvent false
                            }
                            overlayFocus = PlayerOverlayFocus.NextEpisode
                            activateNextEpisode()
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
            audioLabel = audioLabel,
            subtitleLabel = subtitleLabel,
            nextEpisodeLabel = nextEpisodeLabel,
            errorMessage = errorMessage,
            overlayFocus = effectiveOverlayFocus,
            onAudioClick = if (audioLabel != null) { { activateAudioPicker() } } else null,
            onSubtitlesClick = if (subtitleLabel != null) { { activateSubtitlePicker() } } else null,
            onNextEpisodeClick = if (nextEpisodeLabel != null) { { activateNextEpisode() } } else null,
        )
        Box(
            modifier = Modifier.fillMaxSize(),
            contentAlignment = Alignment.CenterEnd,
        ) {
            when (sideSheet) {
                PlayerSideSheet.Audio ->
                    PlayerTrackSideSheet(
                        visible = overlayState.visible,
                        title = "Audio",
                        labels =
                            audioTracks.map { track ->
                                formatAudioPickerLabel(track, selectedAudio)
                            },
                        focusedIndex = sheetFocusIndex,
                    )
                PlayerSideSheet.Subtitles ->
                    PlayerTrackSideSheet(
                        visible = overlayState.visible,
                        title = "Subtitles",
                        labels =
                            buildList {
                                add(formatSubtitleTrackButton(null))
                                subtitleTracks.forEach { track ->
                                    add(formatSubtitlePickerLabel(track, selectedSubtitle))
                                }
                            },
                        focusedIndex = sheetFocusIndex,
                    )
                PlayerSideSheet.None -> Unit
            }
        }
    }
}
package tv.plix.ui

import android.view.KeyEvent
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

class PlayerOverlayStateTest {
    @Test
    fun clampSeekStaysWithinZeroAndDuration() {
        assertEquals(5_000L, clampSeekPosition(15_000L, -10_000L, durationMs = 33_000L))
        assertEquals(0L, clampSeekPosition(3_000L, -10_000L, durationMs = 33_000L))
        assertEquals(33_000L, clampSeekPosition(28_000L, 10_000L, durationMs = 33_000L))
    }

    @Test
    fun clampSeekAllowsForwardWhenDurationUnknown() {
        assertEquals(50_000L, clampSeekPosition(40_000L, 10_000L, durationMs = 0L))
    }

    @Test
    fun showAndHideOverlayVisibility() {
        var state = OverlayVisibilityState(visible = false)
        state = reduceOverlayVisibility(state, OverlayVisibilityEvent.Show)
        assertTrue(state.visible)
        state = reduceOverlayVisibility(state, OverlayVisibilityEvent.Hide)
        assertFalse(state.visible)
    }

    @Test
    fun userInteractionShowsHiddenOverlay() {
        val hidden = OverlayVisibilityState(visible = false)
        val shown = reduceOverlayVisibility(hidden, OverlayVisibilityEvent.UserInteraction)
        assertTrue(shown.visible)

        val alreadyVisible = OverlayVisibilityState(visible = true)
        val unchanged = reduceOverlayVisibility(alreadyVisible, OverlayVisibilityEvent.UserInteraction)
        assertTrue(unchanged.visible)
    }

    @Test
    fun formatPlayerTimestampUsesMinutesAndSeconds() {
        assertEquals("0:05", formatPlayerTimestamp(5_000L))
        assertEquals("21:34", formatPlayerTimestamp(21 * 60_000 + 34_000))
        assertEquals("1:05:00", formatPlayerTimestamp(3_900_000L))
    }

    @Test
    fun playbackModeLabelMapsSessionJsonMode() {
        assertEquals("Direct play", playbackModeLabel("direct_play"))
        assertEquals("Transcode", playbackModeLabel("transcode"))
        assertEquals("Remux", playbackModeLabel("remux"))
    }

    @Test
    fun playerKeyActionMapsRemoteKeys() {
        assertEquals(PlayerKeyAction.ShowOverlay, playerKeyAction(KeyEvent.KEYCODE_DPAD_CENTER))
        assertEquals(PlayerKeyAction.ShowOverlay, playerKeyAction(KeyEvent.KEYCODE_DPAD_UP))
        assertEquals(PlayerKeyAction.SeekBack, playerKeyAction(KeyEvent.KEYCODE_DPAD_LEFT))
        assertEquals(PlayerKeyAction.SeekBack, playerKeyAction(KeyEvent.KEYCODE_MEDIA_REWIND))
        assertEquals(PlayerKeyAction.SeekForward, playerKeyAction(KeyEvent.KEYCODE_DPAD_RIGHT))
        assertEquals(PlayerKeyAction.SeekForward, playerKeyAction(KeyEvent.KEYCODE_MEDIA_FAST_FORWARD))
        assertEquals(PlayerKeyAction.TogglePlayPause, playerKeyAction(KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE))
        assertEquals(PlayerKeyAction.TogglePlayPause, playerKeyAction(KeyEvent.KEYCODE_SPACE))
        assertEquals(PlayerKeyAction.Play, playerKeyAction(KeyEvent.KEYCODE_MEDIA_PLAY))
        assertEquals(PlayerKeyAction.Pause, playerKeyAction(KeyEvent.KEYCODE_MEDIA_PAUSE))
    }

    @Test
    fun playerKeyActionReturnsNullForBackSoBackHandlerCanRun() {
        assertNull(playerKeyAction(KeyEvent.KEYCODE_BACK))
    }

    @Test
    fun playbackModeJsonFromStreamUrlDetectsHlsAndTranscode() {
        assertEquals("transcode", playbackModeJsonFromStreamUrl("http://10.0.0.8:32400/transcode/s1/master.m3u8"))
        assertEquals("direct_play", playbackModeJsonFromStreamUrl("http://10.0.0.8:32400/stream/abc"))
    }
}
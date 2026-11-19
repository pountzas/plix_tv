package tv.plix.ui

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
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
}
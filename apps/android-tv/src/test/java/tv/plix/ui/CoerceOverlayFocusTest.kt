package tv.plix.ui

import kotlin.test.Test
import kotlin.test.assertEquals

class CoerceOverlayFocusTest {
    @Test
    fun coerceOverlayFocus_resetsUnavailableTargets() {
        val limited =
            PlayerOverlayFocusOptions(
                audioAvailable = false,
                subtitlesAvailable = true,
                nextEpisodeAvailable = false,
            )
        assertEquals(
            PlayerOverlayFocus.Transport,
            coerceOverlayFocus(PlayerOverlayFocus.Audio, limited),
        )
        assertEquals(
            PlayerOverlayFocus.Subtitles,
            coerceOverlayFocus(PlayerOverlayFocus.Subtitles, limited),
        )
    }
}
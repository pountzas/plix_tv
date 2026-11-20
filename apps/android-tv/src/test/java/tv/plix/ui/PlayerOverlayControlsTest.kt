package tv.plix.ui

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import tv.plix.player.FakeMediaPlayer

class PlayerOverlayControlsTest {
    @Test
    fun seekBackTenSecondsClampsToZero() {
        val player = FakeMediaPlayer()
        val controls = PlayerOverlayControls(player)

        controls.seekBackTenSeconds(positionMs = 4_000L, durationMs = 120_000L)

        assertEquals(0L, player.lastSeekMs)
    }

    @Test
    fun seekForwardTenSecondsClampsToDuration() {
        val player = FakeMediaPlayer()
        val controls = PlayerOverlayControls(player)

        controls.seekForwardTenSeconds(positionMs = 115_000L, durationMs = 120_000L)

        assertEquals(120_000L, player.lastSeekMs)
    }

    @Test
    fun seekBackTenSecondsSeeksWhenInRange() {
        val player = FakeMediaPlayer()
        val controls = PlayerOverlayControls(player)

        controls.seekBackTenSeconds(positionMs = 55_000L, durationMs = 120_000L)

        assertEquals(45_000L, player.lastSeekMs)
    }

    @Test
    fun togglePlayPauseUsesPlayerPauseAndResume() {
        val player = FakeMediaPlayer()
        val controls = PlayerOverlayControls(player)

        controls.togglePlayPause(isPlaying = true)
        assertTrue(player.paused)

        controls.togglePlayPause(isPlaying = false)
        assertTrue(player.resumed)
    }
}
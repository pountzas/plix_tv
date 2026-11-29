package tv.plix.player

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class FakeMediaPlayerTracksTest {
    private val audioA = PlayerAudioTrack(id = "a1", language = "en", label = "English")
    private val audioB = PlayerAudioTrack(id = "a2", language = "ell", label = "Greek")
    private val subA = PlayerSubtitleTrack(id = "s1", language = "en", label = "English")

    @Test
    fun setAudioTrack_updatesSelection() {
        val player = FakeMediaPlayer()
        player.setAvailableAudioTracks(listOf(audioA, audioB))
        player.setAudioTrack(audioB)
        assertEquals(audioB, player.selectedAudioTrack())
    }

    @Test
    fun setSubtitleTrack_canDisableSubtitles() {
        val player = FakeMediaPlayer()
        player.setAvailableSubtitleTracks(listOf(subA))
        player.setSubtitleTrack(subA)
        player.setSubtitleTrack(null)
        assertNull(player.selectedSubtitleTrack())
    }
}
package tv.plix.ui

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import tv.plix.player.FakeMediaPlayer
import tv.plix.player.PlayerAudioTrack
import tv.plix.player.PlayerSubtitleTrack

class PlayerTrackControlsTest {
    private val audioA = PlayerAudioTrack(id = "a1", language = "en", label = "English")
    private val audioB = PlayerAudioTrack(id = "a2", language = "ell", label = "Greek")
    private val subA = PlayerSubtitleTrack(id = "s1", language = "en", label = "English")

    @Test
    fun cycleAudio_appliesNextTrackOnFakePlayer() {
        val player = FakeMediaPlayer()
        player.setAvailableAudioTracks(listOf(audioA, audioB))
        val controls = PlayerTrackControls(player)

        assertEquals(audioA, controls.cycleAudio())
        assertEquals(audioB, controls.cycleAudio())
        assertEquals(audioA, controls.cycleAudio())
    }

    @Test
    fun cycleSubtitles_turnsOffAfterLastTrack() {
        val player = FakeMediaPlayer()
        player.setAvailableSubtitleTracks(listOf(subA))
        val controls = PlayerTrackControls(player)

        assertEquals(subA, controls.cycleSubtitles())
        assertNull(controls.cycleSubtitles())
    }
}
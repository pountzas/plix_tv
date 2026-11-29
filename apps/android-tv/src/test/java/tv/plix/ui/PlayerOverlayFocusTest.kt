package tv.plix.ui

import android.view.KeyEvent
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertIs
import kotlin.test.assertNull

class PlayerOverlayFocusTest {
    private val options =
        PlayerOverlayFocusOptions(
            audioAvailable = true,
            subtitlesAvailable = true,
            nextEpisodeAvailable = true,
        )

    @Test
    fun dpadDownFromTransport_focusesAudio() {
        val result =
            reducePlayerOverlayKey(
                focus = PlayerOverlayFocus.Transport,
                keyCode = KeyEvent.KEYCODE_DPAD_DOWN,
                options = options,
            )
        val navigate = assertIs<PlayerOverlayKeyEffect.Navigate>(result)
        assertEquals(PlayerOverlayFocus.Audio, navigate.focus)
    }

    @Test
    fun dpadRightFromTransport_fallsThroughToSeek() {
        assertNull(
            reducePlayerOverlayKey(
                focus = PlayerOverlayFocus.Transport,
                keyCode = KeyEvent.KEYCODE_DPAD_RIGHT,
                options = options,
            ),
        )
    }

    @Test
    fun dpadUpFromAudio_returnsTransport() {
        val result =
            reducePlayerOverlayKey(
                focus = PlayerOverlayFocus.Audio,
                keyCode = KeyEvent.KEYCODE_DPAD_UP,
                options = options,
            )
        assertEquals(PlayerOverlayFocus.Transport, assertIs<PlayerOverlayKeyEffect.Navigate>(result).focus)
    }

    @Test
    fun dpadRightFromAudio_focusesSubtitles() {
        val result =
            reducePlayerOverlayKey(
                focus = PlayerOverlayFocus.Audio,
                keyCode = KeyEvent.KEYCODE_DPAD_RIGHT,
                options = options,
            )
        assertEquals(PlayerOverlayFocus.Subtitles, assertIs<PlayerOverlayKeyEffect.Navigate>(result).focus)
    }

    @Test
    fun dpadRightFromSubtitles_focusesNextEpisode() {
        val result =
            reducePlayerOverlayKey(
                focus = PlayerOverlayFocus.Subtitles,
                keyCode = KeyEvent.KEYCODE_DPAD_RIGHT,
                options = options,
            )
        assertEquals(PlayerOverlayFocus.NextEpisode, assertIs<PlayerOverlayKeyEffect.Navigate>(result).focus)
    }

    @Test
    fun centerOnAudio_activatesAudioPicker() {
        val result =
            reducePlayerOverlayKey(
                focus = PlayerOverlayFocus.Audio,
                keyCode = KeyEvent.KEYCODE_DPAD_CENTER,
                options = options,
            )
        assertIs<PlayerOverlayKeyEffect.ActivateAudio>(result)
    }

    @Test
    fun centerOnNextEpisode_activatesNext() {
        val result =
            reducePlayerOverlayKey(
                focus = PlayerOverlayFocus.NextEpisode,
                keyCode = KeyEvent.KEYCODE_DPAD_CENTER,
                options = options,
            )
        assertIs<PlayerOverlayKeyEffect.ActivateNextEpisode>(result)
    }

    @Test
    fun skipsUnavailableTargets() {
        val limited =
            PlayerOverlayFocusOptions(
                audioAvailable = false,
                subtitlesAvailable = true,
                nextEpisodeAvailable = false,
            )
        val fromTransport =
            reducePlayerOverlayKey(
                focus = PlayerOverlayFocus.Transport,
                keyCode = KeyEvent.KEYCODE_DPAD_DOWN,
                options = limited,
            )
        assertEquals(PlayerOverlayFocus.Subtitles, assertIs<PlayerOverlayKeyEffect.Navigate>(fromTransport).focus)
        assertNull(
            reducePlayerOverlayKey(
                focus = PlayerOverlayFocus.Subtitles,
                keyCode = KeyEvent.KEYCODE_DPAD_RIGHT,
                options = limited,
            ),
        )
    }
}
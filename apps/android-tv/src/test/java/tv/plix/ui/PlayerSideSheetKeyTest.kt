package tv.plix.ui

import android.view.KeyEvent
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertIs

class PlayerSideSheetKeyTest {
    @Test
    fun reduceSideSheetKey_back_closesSheet() {
        val result =
            reduceSideSheetKey(
                sheet = PlayerSideSheet.Audio,
                focusIndex = 2,
                keyCode = KeyEvent.KEYCODE_BACK,
                audioCount = 3,
                subtitleCount = 2,
            )
        assertIs<SideSheetKeyEffect.Close>(result)
    }

    @Test
    fun reduceSideSheetKey_up_movesFocus() {
        val result =
            reduceSideSheetKey(
                sheet = PlayerSideSheet.Audio,
                focusIndex = 2,
                keyCode = KeyEvent.KEYCODE_DPAD_UP,
                audioCount = 3,
                subtitleCount = 2,
            )
        val navigate = assertIs<SideSheetKeyEffect.Navigate>(result)
        assertEquals(1, navigate.focusIndex)
    }

    @Test
    fun reduceSideSheetKey_down_clampsAtMaxForAudio() {
        val result =
            reduceSideSheetKey(
                sheet = PlayerSideSheet.Audio,
                focusIndex = 2,
                keyCode = KeyEvent.KEYCODE_DPAD_DOWN,
                audioCount = 3,
                subtitleCount = 2,
            )
        val navigate = assertIs<SideSheetKeyEffect.Navigate>(result)
        assertEquals(2, navigate.focusIndex)
    }

    @Test
    fun reduceSideSheetKey_center_confirmsSelection() {
        val result =
            reduceSideSheetKey(
                sheet = PlayerSideSheet.Subtitles,
                focusIndex = 0,
                keyCode = KeyEvent.KEYCODE_DPAD_CENTER,
                audioCount = 1,
                subtitleCount = 2,
            )
        assertIs<SideSheetKeyEffect.Confirm>(result)
    }

    @Test
    fun reduceSideSheetKey_unknownKey_consumesWithoutChange() {
        val result =
            reduceSideSheetKey(
                sheet = PlayerSideSheet.Audio,
                focusIndex = 1,
                keyCode = KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE,
                audioCount = 2,
                subtitleCount = 1,
            )
        val consume = assertIs<SideSheetKeyEffect.Consume>(result)
        assertEquals(1, consume.focusIndex)
    }
}
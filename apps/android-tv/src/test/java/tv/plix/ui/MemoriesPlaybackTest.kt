package tv.plix.ui

import kotlin.test.Test
import kotlin.test.assertEquals

class MemoriesPlaybackTest {
    @Test
    fun memoryVideo_playbackMediaKind_isMovieSoStreamSessionWorks() {
        assertEquals("movie", memoryVideoPlaybackMediaKind())
    }
}
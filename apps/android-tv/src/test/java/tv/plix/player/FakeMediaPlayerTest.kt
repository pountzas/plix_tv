package tv.plix.player

import kotlin.test.Test
import kotlin.test.assertEquals

class FakeMediaPlayerTest {
    @Test
    fun loadStoresLastUrl() {
        val player = FakeMediaPlayer()
        player.load(
            "http://10.0.0.8:32400/stream/abc",
            sessionId = null,
            startPositionMs = 0L,
        )
        assertEquals("http://10.0.0.8:32400/stream/abc", player.lastUrl)
    }
}

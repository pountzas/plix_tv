package tv.plix.player

import kotlin.test.Test
import kotlin.test.assertEquals

class PlaybackHeadersTest {
    @Test
    fun tokenProducesBearerHeader() {
        assertEquals(
            mapOf("Authorization" to "Bearer secret-token"),
            playbackHttpHeaders("secret-token"),
        )
    }

    @Test
    fun blankTokenProducesNoHeader() {
        assertEquals(emptyMap(), playbackHttpHeaders(null))
        assertEquals(emptyMap(), playbackHttpHeaders("  "))
    }
}

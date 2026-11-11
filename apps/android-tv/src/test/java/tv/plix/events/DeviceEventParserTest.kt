package tv.plix.events

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertIs
import kotlin.test.assertNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

class DeviceEventParserTest {
    @Test
    fun playParsesUrlStreamX() {
        val body =
            buildJsonObject {
                put("sessionId", "s1")
                put("url", "/stream/x")
                put("startPositionMs", 0)
            }

        val event = parseDeviceEvent("Play", body)

        val play = assertIs<DeviceEvent.Play>(event)
        assertEquals("s1", play.sessionId)
        assertEquals("/stream/x", play.url)
        assertEquals(0L, play.startPositionMs)
    }

    @Test
    fun unknownTypeReturnsNull() {
        val body = buildJsonObject {}
        assertNull(parseDeviceEvent("Nope", body))
    }
}

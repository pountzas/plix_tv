package tv.plix.events

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertIs
import kotlin.test.assertNull
import tv.plix.player.FakeMediaPlayer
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

    @Test
    fun sseDataLineParsesPlay() {
        val line =
            """data: {"type":"Play","sessionId":"s1","url":"/stream/abc","startPositionMs":0}"""

        val event = parseSseDataLine(line)

        val play = assertIs<DeviceEvent.Play>(event)
        assertEquals("/stream/abc", play.url)
    }

    @Test
    fun playLoadsAbsoluteUrl() {
        val player = FakeMediaPlayer()
        onDeviceEvent(
            player,
            serverBase = "http://10.0.2.2:32400",
            event =
                DeviceEvent.Play(
                    sessionId = "s1",
                    url = "/stream/abc",
                    startPositionMs = 0,
                ),
        )
        assertEquals("http://10.0.2.2:32400/stream/abc", player.lastUrl)
    }
}

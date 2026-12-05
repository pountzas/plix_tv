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

    @Test
    fun playForwardsSessionIdAndStartPosition() {
        val player = FakeMediaPlayer()
        onDeviceEvent(
            player,
            serverBase = "http://10.0.2.2:32400",
            event =
                DeviceEvent.Play(
                    sessionId = "sess-9",
                    url = "/stream/abc",
                    startPositionMs = 15_000,
                ),
        )
        assertEquals("http://10.0.2.2:32400/stream/abc", player.lastUrl)
        assertEquals("sess-9", player.lastSessionId)
        assertEquals(15_000L, player.lastStartPositionMs)
    }

    @Test
    fun stopWithSessionIdParsesSession() {
        val body = buildJsonObject { put("sessionId", "sess-b") }

        val event = parseDeviceEvent("Stop", body)

        val stop = assertIs<DeviceEvent.Stop>(event)
        assertEquals("sess-b", stop.sessionId)
    }

    @Test
    fun stopWithoutSessionIdParsesNull() {
        val event = parseDeviceEvent("Stop", buildJsonObject {})

        val stop = assertIs<DeviceEvent.Stop>(event)
        assertEquals(null, stop.sessionId)
    }

    @Test
    fun stopForwardsToPlayer() {
        val player = FakeMediaPlayer()
        onDeviceEvent(
            player,
            serverBase = "http://10.0.2.2:32400",
            event = DeviceEvent.Stop(sessionId = null),
        )
        assertEquals(true, player.stopped)
        assertEquals(null, player.lastStopSessionId)
    }

    @Test
    fun stopForwardsSessionIdToPlayer() {
        val player = FakeMediaPlayer()
        onDeviceEvent(
            player,
            serverBase = "http://10.0.2.2:32400",
            event = DeviceEvent.Stop(sessionId = "sess-b"),
        )
        assertEquals(true, player.stopped)
        assertEquals("sess-b", player.lastStopSessionId)
    }

    @Test
    fun pauseForwardsToPlayer() {
        val player = FakeMediaPlayer()
        onDeviceEvent(
            player,
            serverBase = "http://10.0.2.2:32400",
            event = DeviceEvent.Pause,
        )
        assertEquals(true, player.paused)
    }

    @Test
    fun resumeForwardsToPlayer() {
        val player = FakeMediaPlayer()
        onDeviceEvent(
            player,
            serverBase = "http://10.0.2.2:32400",
            event = DeviceEvent.Resume,
        )
        assertEquals(true, player.resumed)
    }

    @Test
    fun seekForwardsPositionToPlayer() {
        val player = FakeMediaPlayer()
        onDeviceEvent(
            player,
            serverBase = "http://10.0.2.2:32400",
            event = DeviceEvent.Seek(positionMs = 42_000),
        )
        assertEquals(42_000L, player.lastSeekMs)
    }
}

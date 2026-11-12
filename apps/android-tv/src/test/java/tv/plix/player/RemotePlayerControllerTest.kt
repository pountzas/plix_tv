package tv.plix.player

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

class RemotePlayerControllerTest {
    private var played: Triple<String, String?, Long>? = null
    private var stopCalls = 0
    private val controller =
        RemotePlayerController(
            onPlay = { url, sessionId, startPositionMs ->
                played = Triple(url, sessionId, startPositionMs)
            },
            onStop = { stopCalls++ },
        )

    @Test
    fun playInvokesOnPlayWithSessionAndStart() {
        controller.load("http://h/stream/a", "sess-1", 5_000L)
        assertEquals(Triple("http://h/stream/a", "sess-1", 5_000L), played)
    }

    @Test
    fun seekAndPauseBeforeAttachAreAppliedOnAttach() {
        controller.seekMs(42_000L)
        controller.pause()
        val player = FakeMediaPlayer()
        controller.attach(player)
        assertEquals(42_000L, player.lastSeekMs)
        assertTrue(player.paused)
    }

    @Test
    fun commandsAfterAttachGoToActivePlayer() {
        val player = FakeMediaPlayer()
        controller.attach(player)
        controller.resume()
        controller.seekMs(1_000L)
        assertTrue(player.resumed)
        assertEquals(1_000L, player.lastSeekMs)
    }

    @Test
    fun stopStopsActivePlayerAndCallsOnStop() {
        val player = FakeMediaPlayer()
        controller.attach(player)
        controller.stop()
        assertTrue(player.stopped)
        assertEquals(1, stopCalls)
    }

    @Test
    fun stopForAnotherSessionDoesNotStopTheCurrentCast() {
        val player = FakeMediaPlayer()
        controller.load("http://h/stream/b", "sess-b", 0L)
        controller.attach(player)

        controller.stop("sess-a")

        assertFalse(player.stopped)
        assertEquals(0, stopCalls)

        controller.stop("sess-b")

        assertTrue(player.stopped)
        assertEquals(1, stopCalls)
    }

    @Test
    fun stopWithoutSessionIdStopsPlayback() {
        val player = FakeMediaPlayer()
        controller.load("http://h/stream/b", "sess-b", 0L)
        controller.attach(player)

        controller.stop(null)

        assertTrue(player.stopped)
        assertEquals(1, stopCalls)
    }

    @Test
    fun newPlayClearsPendingCommands() {
        controller.seekMs(9_000L)
        controller.load("http://h/stream/b", "sess-2", 0L)
        val player = FakeMediaPlayer()
        controller.attach(player)
        assertNull(player.lastSeekMs)
        assertFalse(player.paused)
    }

    @Test
    fun staleStopDoesNotEndTvInitiatedPlayback() {
        val player = FakeMediaPlayer()
        controller.load("http://h/stream/a", "sess-a", 0L)
        controller.showing("sess-local")
        controller.attach(player)

        controller.stop("sess-a")

        assertFalse(player.stopped)
        assertEquals(0, stopCalls)
    }

    @Test
    fun detachClearsTheShownSession() {
        val player = FakeMediaPlayer()
        controller.load("http://h/stream/a", "sess-a", 0L)
        controller.attach(player)
        controller.detach(player)

        controller.stop("sess-a")

        assertEquals(0, stopCalls)
    }

    @Test
    fun detachOfStalePlayerKeepsCurrentPlayer() {
        val old = FakeMediaPlayer()
        val current = FakeMediaPlayer()
        controller.attach(old)
        controller.attach(current)
        controller.detach(old)
        controller.pause()
        assertTrue(current.paused)
        assertFalse(old.paused)
    }
}

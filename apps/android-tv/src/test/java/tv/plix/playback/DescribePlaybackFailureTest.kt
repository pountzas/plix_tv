package tv.plix.playback

import java.io.IOException
import java.net.ConnectException
import java.net.SocketTimeoutException
import java.net.UnknownHostException
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import tv.plix.api.PlixHttpException

class DescribePlaybackFailureTest {
    @Test
    fun fileNotFoundUsesMissingFileCopyAndBackAction() {
        val screen = describePlaybackFailure(reason = "file_not_found")
        assertEquals("This file isn't on the PC anymore", screen.title)
        assertEquals(StateScreenAction.Back, screen.primaryAction)
        assertEquals("Back", screen.primaryActionLabel)
        assertEquals(
            "Run a library scan on the PC if the file was moved or renamed.",
            screen.body,
        )
    }

    @Test
    fun unsupportedCodecReasonsUseConversionCopyAndOkAction() {
        for (reason in listOf("no_video_codec", "audio_codec_unsupported")) {
            val screen = describePlaybackFailure(reason = reason)
            assertEquals("This format needs conversion", screen.title, reason)
            assertEquals(StateScreenAction.Ok, screen.primaryAction)
            assertEquals("OK", screen.primaryActionLabel)
        }
    }

    @Test
    fun networkExceptionsMapToUnreachableServerWithRetry() {
        val serverName = "NIKOS-PC"
        for (error in listOf(UnknownHostException(), ConnectException(), SocketTimeoutException())) {
            val screen = describePlaybackFailure(exception = error, serverDisplayName = serverName)
            assertEquals("Can't reach $serverName", screen.title, error::class.simpleName)
            assertEquals(StateScreenAction.Retry, screen.primaryAction)
            assertEquals("Retry", screen.primaryActionLabel)
            assertEquals(
                "Check the PC is on, Plix is running in the tray, and this TV is on the same Wi‑Fi.",
                screen.body,
            )
            assertTrue(screen.showRePairSecondary, error::class.simpleName)
        }
    }

    @Test
    fun networkFailureInCauseChainMapsToUnreachableServer() {
        val screen =
            describePlaybackFailure(
                exception = RuntimeException(ConnectException("refused")),
                serverDisplayName = "NIKOS-PC",
            )
        assertEquals("Can't reach NIKOS-PC", screen.title)
        assertEquals(StateScreenAction.Retry, screen.primaryAction)
        assertTrue(screen.showRePairSecondary)
    }

    @Test
    fun ioExceptionWithConnectHeuristicMapsToNetwork() {
        val screen =
            describePlaybackFailure(
                exception = IOException("failed to connect to /10.0.0.8"),
                serverDisplayName = "Plix Server",
            )
        assertEquals(StateScreenAction.Retry, screen.primaryAction)
        assertTrue(screen.showRePairSecondary)
    }

    @Test
    fun unknownReasonStillShowsCode() {
        val screen = describePlaybackFailure(reason = "weird_legacy_code")
        assertEquals("Can't play this item", screen.title)
        assertEquals(StateScreenAction.Back, screen.primaryAction)
        assertEquals("Reason: weird_legacy_code", screen.body)
    }

    @Test
    fun playbackSessionNotFoundShowsNotAvailableOnThisDevice() {
        val screen =
            describePlaybackFailure(
                exception =
                    PlixHttpException(
                        404,
                        "POST /api/playback/session failed: 404",
                    ),
                serverDisplayName = "NIKOS-PC",
            )
        assertEquals("Not available on this device", screen.title)
        assertEquals(StateScreenAction.Back, screen.primaryAction)
        assertEquals("Back", screen.primaryActionLabel)
    }

    @Test
    fun unknownExceptionShowsMessageWhenPresent() {
        val screen =
            describePlaybackFailure(
                exception = IllegalStateException("playback session failed"),
                serverDisplayName = "Plix Server",
            )
        assertEquals("Can't play this item", screen.title)
        assertEquals(StateScreenAction.Back, screen.primaryAction)
        assertEquals("playback session failed", screen.body)
    }
}
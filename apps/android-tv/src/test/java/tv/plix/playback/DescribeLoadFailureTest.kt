package tv.plix.playback

import java.net.ConnectException
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class DescribeLoadFailureTest {
    @Test
    fun httpErrorUsesLibraryLoadCopyWithRePairAndRetry() {
        val screen =
            describeLoadFailure(
                exception = IllegalStateException("HTTP 401 Unauthorized"),
                serverDisplayName = "NIKOS-PC",
            )
        assertEquals("Couldn't load your library", screen.title)
        assertEquals("HTTP 401 Unauthorized", screen.body)
        assertEquals(StateScreenAction.Retry, screen.primaryAction)
        assertEquals("Retry", screen.primaryActionLabel)
        assertTrue(screen.showRePairSecondary)
    }

    @Test
    fun networkLoadFailureUsesReachabilityHint() {
        val screen =
            describeLoadFailure(
                exception = ConnectException(),
                serverDisplayName = "NIKOS-PC",
            )
        assertEquals("Couldn't load your library", screen.title)
        assertEquals(StateScreenAction.Retry, screen.primaryAction)
        assertTrue(screen.showRePairSecondary)
        assertEquals(
            "Check the PC is on, Plix is running in the tray, and this TV is on the same Wi‑Fi.",
            screen.body,
        )
    }
}
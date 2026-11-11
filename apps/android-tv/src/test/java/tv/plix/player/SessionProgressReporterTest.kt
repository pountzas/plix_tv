@file:OptIn(kotlinx.coroutines.ExperimentalCoroutinesApi::class)

package tv.plix.player

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest

class SessionProgressReporterTest {
    @Test
    fun reportOncePublishesThePlayersPosition() = runTest {
        val published = mutableListOf<Pair<String, Long>>()
        val reporter =
            SessionProgressReporter(
                sessionId = "sess-1",
                readPositionMs = { 42_000L },
                publish = { sessionId, positionMs -> published += sessionId to positionMs },
            )

        reporter.reportOnce()

        assertEquals(listOf("sess-1" to 42_000L), published)
    }

    @Test
    fun reportsAgainAfterTheIntervalWithAFreshPosition() = runTest {
        var position = 1_000L
        val published = mutableListOf<Long>()
        val job =
            launch {
                reportSessionProgress(
                    sessionId = "sess-1",
                    readPositionMs = { position },
                    publish = { _, positionMs -> published += positionMs },
                    intervalMs = 5_000,
                )
            }

        runCurrent()
        assertEquals(listOf(1_000L), published)
        position = 8_000L
        advanceTimeBy(5_000)
        runCurrent()
        assertEquals(listOf(1_000L, 8_000L), published)
        job.cancel()
    }

    @Test
    fun keepsReportingAfterAFailedPublish() = runTest {
        var calls = 0
        val job =
            launch {
                reportSessionProgress(
                    sessionId = "sess-1",
                    readPositionMs = { 10L },
                    publish = { _, _ ->
                        calls += 1
                        if (calls == 1) error("offline")
                    },
                    intervalMs = 1_000,
                )
            }

        runCurrent()
        assertEquals(1, calls)
        advanceTimeBy(1_000)
        runCurrent()
        assertEquals(2, calls)
        job.cancel()
    }

    @Test
    fun rethrowsCancellationFromPublish() = runTest {
        var calls = 0
        val job =
            launch {
                reportSessionProgress(
                    sessionId = "sess-1",
                    readPositionMs = { 10L },
                    publish = { _, _ ->
                        calls += 1
                        throw CancellationException("stopped")
                    },
                    intervalMs = 5_000,
                )
            }

        runCurrent()
        assertEquals(1, calls)
        assertTrue(job.isCancelled)
    }
}

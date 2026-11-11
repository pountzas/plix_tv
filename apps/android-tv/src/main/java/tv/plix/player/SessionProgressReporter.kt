package tv.plix.player

import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive

class SessionProgressReporter(
    private val sessionId: String,
    private val readPositionMs: () -> Long,
    private val publish: suspend (sessionId: String, positionMs: Long) -> Unit,
) {
    suspend fun reportOnce() {
        publish(sessionId, readPositionMs())
    }
}

suspend fun reportSessionProgress(
    sessionId: String,
    readPositionMs: () -> Long,
    publish: suspend (sessionId: String, positionMs: Long) -> Unit,
    intervalMs: Long = 5_000,
) {
    val reporter = SessionProgressReporter(sessionId, readPositionMs, publish)
    while (currentCoroutineContext().isActive) {
        try {
            reporter.reportOnce()
        } catch (e: kotlinx.coroutines.CancellationException) {
            throw e
        } catch (_: Exception) {
            // offline or 404 after the session was deleted; try again next tick
        }
        delay(intervalMs)
    }
}

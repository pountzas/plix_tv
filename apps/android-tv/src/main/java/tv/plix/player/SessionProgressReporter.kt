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
        runCatching { reporter.reportOnce() }
        delay(intervalMs)
    }
}

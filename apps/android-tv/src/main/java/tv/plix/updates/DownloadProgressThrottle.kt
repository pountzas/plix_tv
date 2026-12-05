package tv.plix.updates

internal class DownloadProgressThrottle(
    private val onProgress: (downloadedBytes: Long, totalBytes: Long) -> Unit,
    private val nowEpochMs: () -> Long = { System.currentTimeMillis() },
    private val minIntervalMs: Long = 100L,
) {
    private var lastWholePercent = -1
    private var lastEmitEpochMs = 0L

    fun report(
        downloadedBytes: Long,
        totalBytes: Long,
        force: Boolean = false,
    ) {
        if (force) {
            emit(downloadedBytes, totalBytes)
            return
        }
        if (totalBytes <= 0L) {
            emit(downloadedBytes, totalBytes)
            return
        }
        val wholePercent = ((downloadedBytes * 100) / totalBytes).toInt().coerceIn(0, 100)
        val now = nowEpochMs()
        if (wholePercent != lastWholePercent || now - lastEmitEpochMs >= minIntervalMs) {
            lastWholePercent = wholePercent
            lastEmitEpochMs = now
            onProgress(downloadedBytes, totalBytes)
        }
    }

    private fun emit(
        downloadedBytes: Long,
        totalBytes: Long,
    ) {
        val wholePercent =
            if (totalBytes <= 0L) {
                -1
            } else {
                ((downloadedBytes * 100) / totalBytes).toInt().coerceIn(0, 100)
            }
        lastWholePercent = wholePercent
        lastEmitEpochMs = nowEpochMs()
        onProgress(downloadedBytes, totalBytes)
    }
}
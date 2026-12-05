package tv.plix.events

import java.util.concurrent.TimeUnit
import java.util.logging.Logger
import kotlin.coroutines.cancellation.CancellationException
import kotlin.coroutines.coroutineContext
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import tv.plix.player.MediaPlayer

private const val INITIAL_BACKOFF_MS = 200L
private const val MAX_BACKOFF_MS = 30_000L

private val logger = Logger.getLogger("tv.plix.events.DeviceEventClient")

class DeviceEventClient(
    private val baseUrl: String,
    private val client: OkHttpClient = eventStreamClient(),
) {
    fun eventsUrl(deviceId: String): String {
        val base = baseUrl.trimEnd('/')
        return "$base/api/devices/$deviceId/events"
    }

    suspend fun collect(
        deviceId: String,
        token: String?,
        player: MediaPlayer,
    ) {
        var backoffMs = INITIAL_BACKOFF_MS
        while (coroutineContext.isActive) {
            val receivedData = readOnce(deviceId, token, player)
            if (!coroutineContext.isActive) {
                return
            }
            logger.warning("event stream closed; reconnecting in ${backoffMs}ms")
            delay(backoffMs)
            backoffMs =
                if (receivedData) {
                    INITIAL_BACKOFF_MS
                } else {
                    (backoffMs * 2).coerceAtMost(MAX_BACKOFF_MS)
                }
        }
    }

    private suspend fun readOnce(
        deviceId: String,
        token: String?,
        player: MediaPlayer,
    ): Boolean =
        withContext(Dispatchers.IO) {
            val request =
                Request.Builder()
                    .url(eventsUrl(deviceId))
                    .header("Accept", "text/event-stream")
                    .apply {
                        if (!token.isNullOrBlank()) {
                            header("Authorization", "Bearer $token")
                        }
                    }
                    .build()
            val call = client.newCall(request)
            // invokeOnCompletion runs only after this block returns, so it can't unblock readLine().
            // This child is cancelled together with the scope and aborts the blocking call right away.
            val canceller =
                launch(start = CoroutineStart.UNDISPATCHED) {
                    try {
                        awaitCancellation()
                    } finally {
                        call.cancel()
                    }
                }
            try {
                call.execute().use { response ->
                    if (!response.isSuccessful) {
                        return@withContext false
                    }
                    val stream = response.body?.byteStream() ?: return@withContext false
                    var receivedData = false
                    stream.bufferedReader().use { source ->
                        while (coroutineContext.isActive) {
                            val line = source.readLine() ?: break
                            receivedData = true
                            val event = parseSseDataLine(line) ?: continue
                            onDeviceEvent(player, baseUrl, event)
                        }
                    }
                    receivedData
                }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                logger.warning("event stream failed: $error")
                false
            } finally {
                canceller.cancel()
                call.cancel()
            }
        }
}

// The server sends an SSE keep-alive comment every second, so 15s of silence means the connection is dead.
private const val EVENT_STREAM_READ_TIMEOUT_SECONDS = 15L

private fun eventStreamClient(): OkHttpClient =
    OkHttpClient.Builder()
        .readTimeout(EVENT_STREAM_READ_TIMEOUT_SECONDS, TimeUnit.SECONDS)
        .build()

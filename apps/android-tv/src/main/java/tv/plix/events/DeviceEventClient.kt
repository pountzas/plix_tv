package tv.plix.events

import java.io.IOException
import java.util.concurrent.TimeUnit
import java.util.logging.Logger
import kotlin.coroutines.cancellation.CancellationException
import kotlin.coroutines.coroutineContext
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.job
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
            val opened = readOnce(deviceId, token, player)
            if (!coroutineContext.isActive) {
                return
            }
            logger.warning("event stream closed; reconnecting in ${backoffMs}ms")
            delay(backoffMs)
            backoffMs =
                if (opened) {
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
            coroutineContext.job.invokeOnCompletion { cause ->
                if (cause != null) {
                    call.cancel()
                }
            }
            try {
                call.execute().use { response ->
                    if (!response.isSuccessful) {
                        return@withContext false
                    }
                    val stream = response.body?.byteStream() ?: return@withContext false
                    stream.bufferedReader().use { source ->
                        while (coroutineContext.isActive) {
                            val line = source.readLine() ?: break
                            val event = parseSseDataLine(line) ?: continue
                            onDeviceEvent(player, baseUrl, event)
                        }
                    }
                    true
                }
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: IOException) {
                logger.warning("event stream read failed: ${error.message}")
                false
            } finally {
                call.cancel()
            }
        }
}

private fun eventStreamClient(): OkHttpClient =
    OkHttpClient.Builder()
        .readTimeout(0, TimeUnit.MILLISECONDS)
        .build()

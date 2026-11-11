package tv.plix.events

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.isActive
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import tv.plix.player.MediaPlayer
import kotlin.coroutines.coroutineContext

class DeviceEventClient(
    private val baseUrl: String,
    private val client: OkHttpClient = OkHttpClient(),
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
            try {
                call.execute().use { response ->
                    if (!response.isSuccessful) {
                        return@withContext
                    }
                    val reader = response.body?.byteStream()?.bufferedReader() ?: return@withContext
                    reader.use { source ->
                        while (coroutineContext.isActive) {
                            val line = source.readLine() ?: break
                            val event = parseSseDataLine(line) ?: continue
                            onDeviceEvent(player, baseUrl, event)
                        }
                    }
                }
            } finally {
                call.cancel()
            }
        }
    }
}

package tv.plix.events

import java.util.concurrent.TimeUnit
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okhttp3.mockwebserver.SocketPolicy
import tv.plix.player.MediaPlayer

class DeviceEventClientTest {
    private lateinit var server: MockWebServer

    @BeforeTest
    fun setUp() {
        server = MockWebServer()
        server.start()
    }

    @AfterTest
    fun tearDown() {
        server.shutdown()
    }

    @Test
    fun deliversPlayAfterIdlePastDefaultReadTimeout() = runBlocking {
        server.enqueue(
            MockResponse()
                .setResponseCode(200)
                .addHeader("Content-Type", "text/event-stream")
                .setBodyDelay(12, TimeUnit.SECONDS)
                .setBody(
                    """data: {"type":"Play","sessionId":"s1","url":"/stream/abc","startPositionMs":0}""" +
                        "\n\n",
                ),
        )
        val loaded = CompletableDeferred<String>()
        val job =
            launch(Dispatchers.IO) {
                DeviceEventClient(serverBase()).collect(
                    deviceId = "tv-1",
                    token = "tok",
                    player = recordingPlayer(loaded),
                )
            }
        try {
            val url = withTimeout(20_000) { loaded.await() }
            assertEquals("${serverBase()}/stream/abc", url)
        } finally {
            job.cancel()
            job.join()
        }
    }

    @Test
    fun reconnectsAfterTheServerDropsTheStream() = runBlocking {
        server.enqueue(
            MockResponse()
                .setResponseCode(200)
                .addHeader("Content-Type", "text/event-stream")
                .setSocketPolicy(SocketPolicy.DISCONNECT_AT_END)
                .setBody(""),
        )
        server.enqueue(
            MockResponse()
                .setResponseCode(200)
                .addHeader("Content-Type", "text/event-stream")
                .setBody(
                    """data: {"type":"Play","sessionId":"s1","url":"/stream/abc","startPositionMs":0}""" +
                        "\n\n",
                ),
        )
        val loaded = CompletableDeferred<String>()
        val job =
            launch(Dispatchers.IO) {
                DeviceEventClient(serverBase()).collect(
                    deviceId = "tv-1",
                    token = "tok",
                    player = recordingPlayer(loaded),
                )
            }
        try {
            val url = withTimeout(5_000) { loaded.await() }
            assertEquals("${serverBase()}/stream/abc", url)
        } finally {
            job.cancel()
            job.join()
        }
    }

    private fun serverBase(): String = server.url("/").toString().trimEnd('/')

    private fun recordingPlayer(loaded: CompletableDeferred<String>): MediaPlayer =
        object : MediaPlayer {
            override fun load(url: String) {
                loaded.complete(url)
            }

            override fun pause() {}

            override fun resume() {}

            override fun seekMs(positionMs: Long) {}
        }
}

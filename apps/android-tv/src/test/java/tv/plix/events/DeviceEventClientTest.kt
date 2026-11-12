package tv.plix.events

import java.util.concurrent.TimeUnit
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue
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
        // Body delays sleep on a MockWebServer task thread. shutdown() waits 5s and
        // does not interrupt that sleep, so a cancelled 60s read would fail teardown.
        Thread.getAllStackTraces().keys
            .filter { it.name.startsWith("MockWebServer") }
            .forEach { it.interrupt() }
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

    @Test
    fun cancellingCollectAbortsABlockedRead() = runBlocking {
        server.enqueue(
            MockResponse()
                .setResponseCode(200)
                .addHeader("Content-Type", "text/event-stream")
                .setBodyDelay(60, TimeUnit.SECONDS)
                .setBody("data: {}\n\n"),
        )
        val job =
            launch(Dispatchers.IO) {
                DeviceEventClient(serverBase()).collect("tv-1", "tok", recordingPlayer(CompletableDeferred()))
            }
        server.takeRequest(5, TimeUnit.SECONDS) ?: error("client never connected")
        job.cancel()
        withTimeout(2_000) { job.join() }
    }

    @Test
    fun backsOffAfterServerErrors() = runBlocking {
        repeat(4) { server.enqueue(MockResponse().setResponseCode(503)) }
        val started = System.nanoTime()
        val job =
            launch(Dispatchers.IO) {
                DeviceEventClient(serverBase()).collect("tv-1", "tok", recordingPlayer(CompletableDeferred()))
            }
        repeat(4) { server.takeRequest(10, TimeUnit.SECONDS) ?: error("missing request ${it + 1}") }
        val elapsedMs = (System.nanoTime() - started) / 1_000_000
        job.cancel()
        job.join()
        // 200 + 400 + 800 ms of backoff before the 4th request.
        assertTrue(elapsedMs >= 1_300, "expected exponential backoff, got ${elapsedMs}ms")
    }

    private fun serverBase(): String = server.url("/").toString().trimEnd('/')

    private fun recordingPlayer(loaded: CompletableDeferred<String>): MediaPlayer =
        object : MediaPlayer {
            override fun load(url: String, sessionId: String?, startPositionMs: Long) {
                loaded.complete(url)
            }

            override fun pause() {}

            override fun resume() {}

            override fun seekMs(positionMs: Long) {}

            override fun stop(sessionId: String?) {}
        }
}

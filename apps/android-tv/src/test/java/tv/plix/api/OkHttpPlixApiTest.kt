package tv.plix.api

import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import tv.plix.capabilities.ReportedCapabilities
import tv.plix.capabilities.TvCapabilities
import tv.plix.pairing.FakeTokenStore
import tv.plix.pairing.StoredDevice

class OkHttpPlixApiTest {
    private lateinit var server: MockWebServer
    private lateinit var tokenStore: FakeTokenStore
    private lateinit var api: OkHttpPlixApi

    @BeforeTest
    fun setUp() {
        server = MockWebServer()
        server.start()
        tokenStore = FakeTokenStore()
        api =
            OkHttpPlixApi(
                baseUrl = server.url("/").toString().trimEnd('/'),
                tokenStore = tokenStore,
                capabilities = { TvCapabilities.report { true } },
            )
    }

    @AfterTest
    fun tearDown() {
        server.shutdown()
    }

    @Test
    fun completePairing_postsPinDeviceFields_andReturnsToken() = runTest {
        server.enqueue(
            MockResponse()
                .setResponseCode(200)
                .setBody("""{"deviceId":"dev-1","token":"tok-abc","certSha256":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}"""),
        )

        val result =
            api.completePairing(pin = "123456", deviceName = "Living room TV", deviceKind = "tv")

        assertEquals("dev-1", result.deviceId)
        assertEquals("tok-abc", result.token)

        val recorded = server.takeRequest()
        assertEquals("POST", recorded.method)
        assertEquals("/api/pairing/complete", recorded.path)
        assertEquals("application/json; charset=utf-8", recorded.getHeader("Content-Type"))
        assertEquals(
            """{"pin":"123456","deviceName":"Living room TV","deviceKind":"tv"}""",
            recorded.body.readUtf8(),
        )
    }

    @Test
    fun listMovies_sendsBearerAndDecodesCatalog() = runTest {
        tokenStore.save(StoredDevice(
            baseUrl = "http://localhost",
            token = "secret-token",
            deviceId = "dev1",
            certSha256 = "a".repeat(64),
        ))
        server.enqueue(
            MockResponse()
                .setResponseCode(200)
                .setBody("""[{"id":"m1","title":"Heat","year":1995,"libraryId":"l1"}]"""),
        )

        val movies = api.listMovies()

        assertEquals("Heat", movies.single().title)
        val recorded = server.takeRequest()
        assertEquals("GET", recorded.method)
        assertEquals("/api/movies", recorded.path)
        assertEquals("Bearer secret-token", recorded.getHeader("Authorization"))
    }

    @Test
    fun listContinueWatching_sendsBearerAndDecodesItems() = runTest {
        tokenStore.save(
            StoredDevice(
                baseUrl = "http://localhost",
                token = "secret-token",
                deviceId = "dev1",
                certSha256 = "a".repeat(64),
            ),
        )
        server.enqueue(
            MockResponse()
                .setResponseCode(200)
                .setBody(
                    """[{"mediaId":"ep-bear","mediaKind":"episode","title":"Honeydew","showTitle":"The Bear","seasonNumber":2,"episodeNumber":4,"positionMs":680000,"durationMs":1360000,"posterUrl":"/images/ep-bear"}]""",
                ),
        )

        val items = api.listContinueWatching()

        assertEquals("The Bear", items.single().showTitle)
        assertEquals(680_000, items.single().positionMs)
        val recorded = server.takeRequest()
        assertEquals("GET", recorded.method)
        assertEquals("/api/continue-watching", recorded.path)
        assertEquals("Bearer secret-token", recorded.getHeader("Authorization"))
    }

    @Test
    fun listShows_sendsBearerAndDecodesCatalog() = runTest {
        tokenStore.save(StoredDevice(
            baseUrl = "http://localhost",
            token = "secret-token",
            deviceId = "dev1",
            certSha256 = "a".repeat(64),
        ))
        server.enqueue(
            MockResponse()
                .setResponseCode(200)
                .setBody("""[{"id":"show-bear","title":"The Bear","libraryId":"lib-tv","posterUrl":"/images/show-bear"}]"""),
        )

        val shows = api.listShows()

        assertEquals("The Bear", shows.single().title)
        assertEquals("/images/show-bear", shows.single().posterUrl)
        val recorded = server.takeRequest()
        assertEquals("GET", recorded.method)
        assertEquals("/api/shows", recorded.path)
        assertEquals("Bearer secret-token", recorded.getHeader("Authorization"))
    }

    @Test
    fun listMemories_sendsBearerAndDecodesItems() = runTest {
        tokenStore.save(
            StoredDevice(
                baseUrl = "http://localhost",
                token = "secret-token",
                deviceId = "dev1",
                certSha256 = "a".repeat(64),
            ),
        )
        server.enqueue(
            MockResponse()
                .setResponseCode(200)
                .setBody(
                    """[{"id":"memory:lib:holiday.jpg","libraryId":"lib","path":"/trips/holiday.jpg","mediaKind":"photo","takenAt":"2025-06-01T12:00:00Z"}]""",
                ),
        )

        val items = api.listMemories()

        assertEquals("photo", items.single().mediaKind.name.lowercase())
        val recorded = server.takeRequest()
        assertEquals("GET", recorded.method)
        val requestUrl = checkNotNull(recorded.requestUrl)
        assertEquals("/api/memories", requestUrl.encodedPath)
        assertEquals("limit=100&offset=0", requestUrl.query)
        assertEquals("Bearer secret-token", recorded.getHeader("Authorization"))
    }

    @Test
    fun listMemories_fetchesSecondPageWhenFirstIsFull() = runTest {
        tokenStore.save(
            StoredDevice(
                baseUrl = "http://localhost",
                token = "secret-token",
                deviceId = "dev1",
                certSha256 = "a".repeat(64),
            ),
        )
        val firstJson = buildString {
            append('[')
            repeat(100) { index ->
                if (index > 0) append(',')
                append(
                    """{"id":"mem-$index","libraryId":"lib","path":"/p/$index.jpg","mediaKind":"photo"}""",
                )
            }
            append(']')
        }
        server.enqueue(MockResponse().setResponseCode(200).setBody(firstJson))
        server.enqueue(
            MockResponse()
                .setResponseCode(200)
                .setBody(
                    """[{"id":"mem-100","libraryId":"lib","path":"/p/100.jpg","mediaKind":"photo"}]""",
                ),
        )

        val items = api.listMemories()

        assertEquals(101, items.size)
        val first = server.takeRequest()
        assertEquals("limit=100&offset=0", first.requestUrl!!.query)
        val second = server.takeRequest()
        assertEquals("limit=100&offset=100", second.requestUrl!!.query)
    }

    @Test
    fun listMemories_returnsLegacyOversizedPageWithoutLooping() = runTest {
        tokenStore.save(
            StoredDevice(
                baseUrl = "http://localhost",
                token = "secret-token",
                deviceId = "dev1",
                certSha256 = "a".repeat(64),
            ),
        )
        val legacyJson = buildString {
            append('[')
            repeat(150) { index ->
                if (index > 0) append(',')
                append(
                    """{"id":"mem-$index","libraryId":"lib","path":"/p/$index.jpg","mediaKind":"photo"}""",
                )
            }
            append(']')
        }
        server.enqueue(MockResponse().setResponseCode(200).setBody(legacyJson))

        val items = api.listMemories()

        assertEquals(150, items.size)
        assertEquals(1, server.requestCount)
    }

    @Test
    fun getMovie_sendsBearerAndDecodesDetail() = runTest {
        tokenStore.save(
            StoredDevice(
                baseUrl = "http://localhost",
                token = "secret-token",
                deviceId = "dev1",
                certSha256 = "a".repeat(64),
            ),
        )
        server.enqueue(
            MockResponse()
                .setResponseCode(200)
                .setBody(
                    """{"id":"m-heat","title":"Heat","year":1995,"libraryId":"lib-movies","fileName":"Heat (1995).mkv","durationMs":10200000,"video":{"codec":"h264","width":1920,"height":1080},"audioTracks":[{"index":1,"codec":"ac3","language":"eng","channels":6}],"subtitleTracks":[],"progressMs":6312000,"watched":false}""",
                ),
        )

        val movie = api.getMovie("m/heat")

        assertEquals("Heat", movie.title)
        assertEquals(6_312_000, movie.progressMs)
        val recorded = server.takeRequest()
        assertEquals("GET", recorded.method)
        assertEquals("/api/movies/m%2Fheat", recorded.path)
        assertEquals("Bearer secret-token", recorded.getHeader("Authorization"))
    }

    @Test
    fun getShow_sendsBearerAndDecodesDetail() = runTest {
        tokenStore.save(
            StoredDevice(
                baseUrl = "http://localhost",
                token = "secret-token",
                deviceId = "dev1",
                certSha256 = "a".repeat(64),
            ),
        )
        server.enqueue(
            MockResponse()
                .setResponseCode(200)
                .setBody(
                    """{"id":"show/bear","title":"The Bear","libraryId":"lib-tv","seasonCount":3,"episodeCount":28,"seasons":[{"seasonNumber":1,"episodeCount":8}],"resumeEpisodeId":"ep-s2e4"}""",
                ),
        )

        val show = api.getShow("show/bear")

        assertEquals("The Bear", show.title)
        assertEquals("ep-s2e4", show.resumeEpisodeId)
        val recorded = server.takeRequest()
        assertEquals("GET", recorded.method)
        assertEquals("/api/shows/show%2Fbear", recorded.path)
        assertEquals("Bearer secret-token", recorded.getHeader("Authorization"))
    }

    @Test
    fun listShowEpisodes_percentEncodesSpacesAsPercent20NotPlus() = runTest {
        tokenStore.save(
            StoredDevice(
                baseUrl = "http://localhost",
                token = "secret-token",
                deviceId = "dev1",
                certSha256 = "a".repeat(64),
            ),
        )
        server.enqueue(MockResponse().setResponseCode(200).setBody("[]"))

        api.listShowEpisodes("show:lib1:The Bear")

        val path = requireNotNull(server.takeRequest().path)
        assertEquals("/api/shows/show:lib1:The%20Bear/episodes", path)
        assertFalse(path.contains("+"), "path must not use form-encoding plus for spaces: $path")
    }

    @Test
    fun listShowEpisodes_sendsBearerAndDecodesEpisodes() = runTest {
        tokenStore.save(StoredDevice(
            baseUrl = "http://localhost",
            token = "secret-token",
            deviceId = "dev1",
            certSha256 = "a".repeat(64),
        ))
        server.enqueue(
            MockResponse()
                .setResponseCode(200)
                .setBody("""[{"id":"ep-bear","seasonNumber":2,"episodeNumber":4,"title":null,"missing":false,"progressMs":0,"watched":false,"durationMs":null}]"""),
        )

        val episodes = api.listShowEpisodes("show/bear")

        assertEquals(2, episodes.single().seasonNumber)
        assertEquals(4, episodes.single().episodeNumber)
        val recorded = server.takeRequest()
        assertEquals("GET", recorded.method)
        assertEquals("/api/shows/show%2Fbear/episodes", recorded.path)
        assertEquals("Bearer secret-token", recorded.getHeader("Authorization"))
    }

    @Test
    fun listMovieVersions_getsBearerVersionsPath() = runTest {
        tokenStore.save(
            StoredDevice(
                baseUrl = "http://localhost",
                token = "tok",
                deviceId = "dev1",
                certSha256 = "a".repeat(64),
            ),
        )
        server.enqueue(
            MockResponse()
                .setResponseCode(200)
                .setBody(
                    """[{"id":"file-hd","label":"1080p","height":1080,"fileName":"1080.mkv"},{"id":"file-uhd","label":"2160p","height":2160,"fileName":"2160.mkv"}]""",
                ),
        )

        val versions = api.listMovieVersions("movie/heat")

        assertEquals(2, versions.size)
        assertEquals("file-uhd", versions[1].id)
        val recorded = server.takeRequest()
        assertEquals("GET", recorded.method)
        assertEquals("/api/movies/movie%2Fheat/versions", recorded.path)
        assertEquals("Bearer tok", recorded.getHeader("Authorization"))
    }

    @Test
    fun createPlaybackSession_postsMediaFieldsWithBearer() = runTest {
        tokenStore.save(StoredDevice(
            baseUrl = "http://localhost",
            token = "tok",
            deviceId = "dev1",
            certSha256 = "a".repeat(64),
        ))
        server.enqueue(
            MockResponse()
                .setResponseCode(200)
                .setBody("""{"mode":"direct_play","url":"/stream/m1","reason":null}"""),
        )

        val session = api.createPlaybackSession(mediaId = "m1", mediaKind = "movie")

        assertEquals("direct_play", session.mode)
        assertEquals("/stream/m1", session.url)
        assertEquals(null, session.reason)

        val recorded = server.takeRequest()
        assertEquals("POST", recorded.method)
        assertEquals("/api/playback/session", recorded.path)
        assertEquals("Bearer tok", recorded.getHeader("Authorization"))
        assertEquals(
            """{"mediaId":"m1","mediaKind":"movie","clientCapabilities":${Json.encodeToString(TvCapabilities.report { true })}}""",
            recorded.body.readUtf8(),
        )
    }

    @Test
    fun deleteDevice_percentEncodesSpacesInDeviceId() = runTest {
        tokenStore.save(
            StoredDevice(
                baseUrl = "http://localhost",
                token = "tok",
                deviceId = "dev1",
                certSha256 = "a".repeat(64),
            ),
        )
        server.enqueue(MockResponse().setResponseCode(204))

        api.deleteDevice("Living room TV")

        val path = requireNotNull(server.takeRequest().path)
        assertEquals("/api/devices/Living%20room%20TV", path)
        assertFalse(path.contains("+"), "path must not use form-encoding plus for spaces: $path")
    }

    @Test
    fun putDeviceCapabilities_putsTheReportedProfileWithBearer() = runTest {
        tokenStore.save(StoredDevice(
            baseUrl = "http://localhost",
            token = "tok",
            deviceId = "dev1",
            certSha256 = "a".repeat(64),
        ))
        server.enqueue(MockResponse().setResponseCode(204))
        val reported =
            ReportedCapabilities(
                video = listOf("h264", "hevc"),
                audio = listOf("aac", "ac3", "eac3"),
                containers = listOf("mp4", "mkv"),
            )

        api.putDeviceCapabilities(deviceId = "dev-1", capabilities = reported)

        val recorded = server.takeRequest()
        assertEquals("PUT", recorded.method)
        assertEquals("/api/devices/dev-1/capabilities", recorded.path)
        assertEquals("Bearer tok", recorded.getHeader("Authorization"))
        assertEquals("application/json; charset=utf-8", recorded.getHeader("Content-Type"))
        assertEquals(Json.encodeToString(reported), recorded.body.readUtf8())
    }

    @Test
    fun putDeviceCapabilities_percentEncodesSpacesInDeviceId() = runTest {
        tokenStore.save(
            StoredDevice(
                baseUrl = "http://localhost",
                token = "tok",
                deviceId = "dev1",
                certSha256 = "a".repeat(64),
            ),
        )
        server.enqueue(MockResponse().setResponseCode(204))
        val reported =
            ReportedCapabilities(
                video = listOf("h264"),
                audio = listOf("aac"),
                containers = listOf("mp4"),
            )

        api.putDeviceCapabilities(deviceId = "Living room TV", capabilities = reported)

        val recorded = server.takeRequest()
        val path = requireNotNull(recorded.path)
        assertEquals("/api/devices/Living%20room%20TV/capabilities", path)
        assertFalse(path.contains("+"), "path must not use form-encoding plus for spaces: $path")
    }

    @Test
    fun deletePlaybackSession_sendsDelete() = runTest {
        tokenStore.save(StoredDevice(
            baseUrl = "http://localhost",
            token = "tok",
            deviceId = "dev1",
            certSha256 = "a".repeat(64),
        ))
        server.enqueue(MockResponse().setResponseCode(204))

        api.deletePlaybackSession("sess-1")

        val recorded = server.takeRequest()
        assertEquals("DELETE", recorded.method)
        assertEquals("/api/playback/session/sess-1", recorded.path)
        assertEquals("Bearer tok", recorded.getHeader("Authorization"))
    }

    @Test
    fun putSessionPosition_putsPositionJsonWithBearer() = runTest {
        tokenStore.save(StoredDevice(
            baseUrl = "http://localhost",
            token = "tok",
            deviceId = "dev1",
            certSha256 = "a".repeat(64),
        ))
        server.enqueue(MockResponse().setResponseCode(204))

        api.putSessionPosition(sessionId = "sess-1", positionMs = 42_000L)

        val recorded = server.takeRequest()
        assertEquals("PUT", recorded.method)
        assertEquals("/api/playback/sess-1/position", recorded.path)
        assertEquals("Bearer tok", recorded.getHeader("Authorization"))
        assertEquals("application/json; charset=utf-8", recorded.getHeader("Content-Type"))
        assertEquals("""{"positionMs":42000}""", recorded.body.readUtf8())
    }
}

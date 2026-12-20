package tv.plix.pairing

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlinx.coroutines.test.runTest
import tv.plix.api.MediaVersionDto
import tv.plix.api.PairingComplete
import tv.plix.api.PlaybackSessionDto
import tv.plix.playback.moviePlaybackMediaId
import tv.plix.capabilities.ReportedCapabilities

class FakePlixApiMovieVersionsTest {
    private val hd =
        MediaVersionDto(id = "file-1080", label = "1080p", height = 1080, fileName = "1080.mkv")
    private val uhd =
        MediaVersionDto(id = "file-2160", label = "2160p", height = 2160, fileName = "2160.mkv")

    @Test
    fun createPlaybackSession_receivesSelectedMediaFileId() = runTest {
        val api =
            FakePlixApi(
                response = PairingComplete("dev", "tok", "a".repeat(64)),
                movieVersions = mapOf("movie-1" to listOf(hd, uhd)),
                session = PlaybackSessionDto(mode = "direct_play", url = "/stream/file-1080", reason = null),
            )
        val caps =
            ReportedCapabilities(video = listOf("h264", "hevc"), audio = listOf("aac"), containers = listOf("mkv"))
        val mediaId =
            moviePlaybackMediaId(
                catalogId = "movie-1",
                versions = api.listMovieVersions("movie-1"),
                selectedVersionId = "file-1080",
                caps = caps,
            )

        api.createPlaybackSession(mediaId = mediaId, mediaKind = "movie")

        assertEquals("file-1080", api.lastSessionMediaId)
    }
}
package tv.plix.playback

import kotlin.test.Test
import kotlin.test.assertEquals

class SessionMapperTest {
    @Test
    fun directPlayBuildsAbsoluteUrl() {
        val d = mapSession("direct_play", "/stream/abc", null, baseUrl = "http://10.0.0.8:32400")
        assertEquals(PlaybackDecision.DirectPlay("http://10.0.0.8:32400/stream/abc"), d)
    }

    @Test
    fun unavailableMapsFileNotFoundReason() {
        val d = mapSession("unavailable", null, "file_not_found", baseUrl = "http://10.0.0.8:32400")
        assertEquals(PlaybackDecision.Unavailable("file_not_found"), d)
    }

    @Test
    fun transcodeMapsToAbsoluteHlsUrl() {
        val d = mapSession("transcode", "/transcode/s1/master.m3u8", null, baseUrl = "http://10.0.0.8:32400")
        assertEquals(
            PlaybackDecision.Transcode("http://10.0.0.8:32400/transcode/s1/master.m3u8"),
            d,
        )
    }

    @Test
    fun remuxMapsToSameTranscodeHlsUrl() {
        val d = mapSession("remux", "/transcode/s1/master.m3u8", null, baseUrl = "http://10.0.0.8:32400")
        assertEquals(
            PlaybackDecision.Transcode("http://10.0.0.8:32400/transcode/s1/master.m3u8"),
            d,
        )
    }
}

package tv.plix.capabilities

import kotlinx.serialization.Serializable

/**
 * Codecs and containers an Android TV tells the server it can play.
 *
 * [TvCapabilities.report] is a documented Media3 baseline, not a live MediaCodec
 * probe. ExoPlayer on Android TV direct-plays H.264 and HEVC, AAC / AC-3 / E-AC-3,
 * and MP4 / MKV. A TV that has not published this profile still falls back to
 * h264 / aac / mp4.
 */
@Serializable
data class ReportedCapabilities(
    val video: List<String>,
    val audio: List<String>,
    val containers: List<String>,
)

object TvCapabilities {
    fun report(): ReportedCapabilities =
        ReportedCapabilities(
            video = listOf("h264", "hevc"),
            audio = listOf("aac", "ac3", "eac3"),
            containers = listOf("mp4", "mkv"),
        )
}

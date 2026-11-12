package tv.plix.capabilities

import android.media.MediaCodecList
import androidx.media3.common.MimeTypes
import kotlinx.serialization.Serializable

/**
 * Codecs and containers an Android TV tells the server it can play.
 *
 * H.264, AAC, MP4, and MKV are always reported. HEVC, AC-3, and E-AC-3 are
 * included only when the device has a platform decoder. [report] is pure so
 * tests can supply [hasDecoder]. [detect] reads [MediaCodecList] on a device.
 * A TV that has not published a profile still falls back to h264 / aac / mp4.
 */
@Serializable
data class ReportedCapabilities(
    val video: List<String>,
    val audio: List<String>,
    val containers: List<String>,
)

object TvCapabilities {
    /** Pure: tests pass a fake [hasDecoder]. Production uses [detect]. */
    fun report(hasDecoder: (mime: String) -> Boolean): ReportedCapabilities =
        ReportedCapabilities(
            video = buildList {
                add("h264")
                if (hasDecoder(MimeTypes.VIDEO_H265)) add("hevc")
            },
            audio = buildList {
                add("aac")
                if (hasDecoder(MimeTypes.AUDIO_AC3)) add("ac3")
                if (hasDecoder(MimeTypes.AUDIO_E_AC3)) add("eac3")
            },
            containers = listOf("mp4", "mkv"),
        )

    /** Real device profile from the platform decoder list. */
    fun detect(): ReportedCapabilities = report(::platformHasDecoder)
}

private fun platformHasDecoder(mime: String): Boolean =
    MediaCodecList(MediaCodecList.REGULAR_CODECS).codecInfos.any { info ->
        !info.isEncoder && info.supportedTypes.any { it.equals(mime, ignoreCase = true) }
    }

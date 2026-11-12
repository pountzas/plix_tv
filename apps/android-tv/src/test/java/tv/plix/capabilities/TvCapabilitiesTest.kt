package tv.plix.capabilities

import kotlin.test.Test
import kotlin.test.assertEquals

class TvCapabilitiesTest {
    @Test
    fun report_includesHevcAndAc3WhenThoseDecodersExist() {
        assertEquals(
            ReportedCapabilities(
                video = listOf("h264", "hevc"),
                audio = listOf("aac", "ac3", "eac3"),
                containers = listOf("mp4", "mkv"),
            ),
            TvCapabilities.report { true },
        )
    }

    @Test
    fun report_omitsHevcAndAc3WhenThoseDecodersAreMissing() {
        assertEquals(
            ReportedCapabilities(
                video = listOf("h264"),
                audio = listOf("aac"),
                containers = listOf("mp4", "mkv"),
            ),
            TvCapabilities.report { false },
        )
    }
}

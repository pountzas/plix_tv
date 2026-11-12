package tv.plix.capabilities

import kotlin.test.Test
import kotlin.test.assertEquals

class TvCapabilitiesTest {
    @Test
    fun report_returnsTheMedia3BaselineProfile() {
        assertEquals(
            ReportedCapabilities(
                video = listOf("h264", "hevc"),
                audio = listOf("aac", "ac3", "eac3"),
                containers = listOf("mp4", "mkv"),
            ),
            TvCapabilities.report(),
        )
    }
}

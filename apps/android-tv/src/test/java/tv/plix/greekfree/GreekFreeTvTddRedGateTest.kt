package tv.plix.greekfree

import kotlin.test.Test
import kotlin.test.assertTrue

class GreekFreeTvTddRedGateTest {
    @Test
    fun redGate_greekFreeTvRoutingNotImplementedYet() {
        assertTrue(resolveGreekFreeTvPlaybackPath("GR", "mega", null) == GreekFreeTvPlaybackPath.OfficialWebView)
    }
}
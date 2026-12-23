package tv.plix.greekfree

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue
import tv.plix.api.GreekFreeTvPlayerSelectorChannelDto
import tv.plix.api.GreekFreeTvPlayerSelectorConfigDto

class OfficialPageWebViewSupportTest {
    @Test
    fun isHttpOrHttpsUrl_rejectsNonHttpSchemes() {
        assertTrue(isHttpOrHttpsUrl("https://example.test/watch"))
        assertFalse(isHttpOrHttpsUrl("javascript:alert(1)"))
    }

    @Test
    fun playSelector_usesServerValueWhenPresent() {
        val config =
            GreekFreeTvPlayerSelectorConfigDto(
                version = 1,
                channels =
                    mapOf(
                        "mega" to GreekFreeTvPlayerSelectorChannelDto(officialPagePlaySelector = ".play"),
                    ),
            )
        assertEquals(".play", officialPagePlaySelectorForChannel("mega", config))
    }

    @Test
    fun autoplayScript_quotesSelectorForInjection() {
        val selector = """.btn[aria-label="play"]"""
        val script = buildOfficialPageAutoplayScript(selector)
        assertTrue(script.contains(jsStringLiteral(selector)))
    }
}
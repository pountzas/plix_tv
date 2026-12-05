package tv.plix.pairing

import kotlin.test.Test
import kotlin.test.assertEquals

class ResolveServerUrlTest {
    @Test
    fun resolveServerUrl_prefersIntentThenStoredThenFallback() {
        assertEquals(
            "http://intent:32400",
            resolveServerUrl(
                intentBaseUrl = "http://intent:32400",
                storedBaseUrl = "http://stored:32400",
                defaultBaseUrl = EMULATOR_LOOPBACK_BASE_URL,
            ),
        )
        assertEquals(
            "http://stored:32400",
            resolveServerUrl(
                intentBaseUrl = null,
                storedBaseUrl = "http://stored:32400",
                defaultBaseUrl = EMULATOR_LOOPBACK_BASE_URL,
            ),
        )
    }

    @Test
    fun resolveServerUrl_usesEmulatorFallbackOnlyWhenProvided() {
        assertEquals(
            EMULATOR_LOOPBACK_BASE_URL,
            resolveServerUrl(
                intentBaseUrl = null,
                storedBaseUrl = null,
                defaultBaseUrl = EMULATOR_LOOPBACK_BASE_URL,
            ),
        )
        assertEquals(
            "",
            resolveServerUrl(
                intentBaseUrl = null,
                storedBaseUrl = null,
                defaultBaseUrl = "",
            ),
        )
    }
}
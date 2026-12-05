package tv.plix.pairing

import kotlin.test.Test
import kotlin.test.assertEquals

class DefaultServerUrlTest {
    @Test
    fun fallbackBaseUrl_usesEmulatorLoopbackOnDebugEmulator() {
        assertEquals(
            EMULATOR_LOOPBACK_BASE_URL,
            fallbackBaseUrl(isEmulator = true, isDebug = true),
        )
    }

    @Test
    fun fallbackBaseUrl_isEmptyOnRealDevice() {
        assertEquals("", fallbackBaseUrl(isEmulator = false, isDebug = true))
        assertEquals("", fallbackBaseUrl(isEmulator = false, isDebug = false))
    }

    @Test
    fun fallbackBaseUrl_isEmptyOnReleaseEmulatorBuild() {
        assertEquals("", fallbackBaseUrl(isEmulator = true, isDebug = false))
    }
}
package tv.plix.pairing

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse

class ServerUrlSelectionTest {
    @Test
    fun manualUrl_isKeptWhenDiscoveryReportsAnotherHost() {
        val selection = ServerUrlSelection("http://10.0.2.2:32400")

        selection.onManual("http://192.168.1.50:32400")
        selection.onDiscovered("http://192.168.1.20:32400")

        assertEquals("http://192.168.1.50:32400", selection.url)
    }

    @Test
    fun discovery_replacesInitialUrlWhenNothingWasTyped() {
        val selection = ServerUrlSelection("http://10.0.2.2:32400")

        selection.onDiscovered(found = "http://192.168.1.20:32400", displayName = "NIKOS-PC")

        assertEquals("http://192.168.1.20:32400", selection.url)
        assertEquals("NIKOS-PC", selection.discoveredName)
        assertFalse(selection.manual)
    }

    @Test
    fun reset_letsDiscoveryReplaceTheUrlAgain() {
        val selection = ServerUrlSelection("http://10.0.2.2:32400")
        selection.onManual("http://192.168.1.50:32400")

        selection.reset()
        selection.onDiscovered("http://192.168.1.20:32400")

        assertEquals("http://192.168.1.20:32400", selection.url)
        assertFalse(selection.manual)
    }

    @Test
    fun beginPairing_ignoresDiscoveryUntilTheAttemptFails() {
        val selection = ServerUrlSelection("http://192.168.1.20:32400")

        selection.beginPairing()
        selection.onDiscovered("http://192.168.1.21:32400")
        assertEquals("http://192.168.1.20:32400", selection.url)

        selection.pairingFailed()
        selection.onDiscovered("http://192.168.1.21:32400")
        assertEquals("http://192.168.1.21:32400", selection.url)
    }

    @Test
    fun failedPair_keepsATypedUrlLocked() {
        val selection = ServerUrlSelection("http://10.0.2.2:32400")
        selection.onManual("http://192.168.1.50:32400")

        selection.beginPairing()
        selection.pairingFailed()
        selection.onDiscovered("http://192.168.1.20:32400")

        assertEquals("http://192.168.1.50:32400", selection.url)
    }

    @Test
    fun onPaired_switchesToTheStoredUrl() {
        val selection = ServerUrlSelection("192.168.1.20:32400/")

        selection.beginPairing()
        selection.onPaired("http://192.168.1.20:32400")

        assertEquals("http://192.168.1.20:32400", selection.url)
    }
}

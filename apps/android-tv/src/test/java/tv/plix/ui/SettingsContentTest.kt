package tv.plix.ui

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue
import tv.plix.api.DeviceDto
import tv.plix.api.ServerInfoDto

class SettingsContentTest {
    @Test
    fun buildSettingsContent_showsServerAddressThisTvAndTokenStatus() {
        val content =
            buildSettingsContent(
                serverUrl = "https://192.168.1.9:32400",
                serverInfo =
                    ServerInfoDto(
                        name = "NIKOS-PC",
                        version = "0.4.0",
                        apiVersion = "0.3.0-slice3",
                    ),
                ownDevice = DeviceDto(id = "tv-self", name = "Living room TV", kind = "tv"),
                appVersion = "0.4.0",
                hasToken = true,
                serverReachable = true,
            )

        assertEquals("NIKOS-PC", content.serverName)
        assertEquals("https://192.168.1.9:32400", content.serverAddress)
        assertTrue(content.serverConnected)
        assertEquals("Living room TV", content.thisTvName)
        assertEquals("tv", content.thisTvKind)
        assertEquals("Saved on this TV", content.tokenStatus)
        assertFalse(content.tokenValueVisible)
        assertEquals("0.4.0", content.appVersion)
        assertEquals("0.3.0-slice3", content.apiVersion)
    }

    @Test
    fun buildSettingsContent_staysConnectedWhenOwnDeviceMissing() {
        val content =
            buildSettingsContent(
                serverUrl = "https://192.168.1.9:32400",
                serverInfo =
                    ServerInfoDto(
                        name = "NIKOS-PC",
                        version = "0.4.0",
                        apiVersion = "0.3.0-slice3",
                    ),
                ownDevice = null,
                appVersion = "0.4.0",
                hasToken = true,
                serverReachable = true,
            )

        assertTrue(content.serverConnected)
        assertEquals("This TV", content.thisTvName)
        assertEquals("tv", content.thisTvKind)
    }

    @Test
    fun buildSettingsContent_marksDisconnectedWhenServerUnreachable() {
        val content =
            buildSettingsContent(
                serverUrl = "https://192.168.1.9:32400",
                serverInfo = null,
                ownDevice = null,
                appVersion = "0.4.0",
                hasToken = true,
                serverReachable = false,
            )

        assertFalse(content.serverConnected)
        assertEquals("Unknown", content.serverName)
        assertEquals("Saved on this TV", content.tokenStatus)
    }
}
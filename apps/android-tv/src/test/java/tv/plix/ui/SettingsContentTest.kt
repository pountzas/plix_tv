package tv.plix.ui

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue
import tv.plix.api.DeviceDto
import tv.plix.api.ServerInfoDto
import tv.plix.watch.SettingsProviderOption
import tv.plix.watch.WatchOnPreferences
import tv.plix.watch.splitWatchProvidersForDisplay
import tv.plix.api.WatchProviderDto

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

    @Test
    fun buildSettingsPlaybackContent_defaultsRegionGrAndShowAllOff() {
        val playback =
            buildSettingsPlaybackContent(
                prefs = WatchOnPreferences(),
                providerOptions =
                    listOf(
                        SettingsProviderOption(providerId = 8, name = "Netflix"),
                        SettingsProviderOption(providerId = 531, name = "Cosmote TV"),
                    ),
            )
        assertEquals("GR", playback.regionCode)
        assertEquals("Greece", playback.regionName)
        assertFalse(playback.showAllServices)
        assertEquals("None ticked", playback.tickedSummary)
    }

    @Test
    fun buildSettingsPlaybackContent_marksCosmotePaidAndFourTickedSummary() {
        val playback =
            buildSettingsPlaybackContent(
                prefs =
                    WatchOnPreferences(
                        subscribedProviderIds = setOf(8, 119, 337, 531),
                    ),
                providerOptions =
                    listOf(
                        SettingsProviderOption(providerId = 8, name = "Netflix"),
                        SettingsProviderOption(providerId = 531, name = "Cosmote TV"),
                    ),
            )
        assertEquals("4 ticked", playback.tickedSummary)
        val cosmote = playback.providerRows.single { it.providerId == 531 }
        assertTrue(cosmote.isPaid)
        assertEquals("Cosmote TV · Paid", providerRowLabel(cosmote))
    }

    @Test
    fun buildSettingsContent_showsAdminAndAgeLimitForLimitedNonAdminTv() {
        val content =
            buildSettingsContent(
                serverUrl = "https://192.168.1.9:32400",
                serverInfo =
                    ServerInfoDto(
                        name = "NIKOS-PC",
                        version = "0.4.0",
                        apiVersion = "0.3.0-slice3",
                    ),
                ownDevice =
                    DeviceDto(
                        id = "tv-self",
                        name = "Living room TV",
                        kind = "tv",
                        isAdmin = false,
                        maxPegi = 12,
                    ),
                appVersion = "0.4.0",
                hasToken = true,
                serverReachable = true,
            )

        assertEquals("Not admin", content.adminLabel)
        assertEquals("PEGI 12", content.ageLimitLabel)
    }

    @Test
    fun buildSettingsContent_adminTvShowsNoAgeLimit() {
        val content =
            buildSettingsContent(
                serverUrl = "https://192.168.1.9:32400",
                serverInfo = null,
                ownDevice =
                    DeviceDto(
                        id = "tv-self",
                        name = "Living room TV",
                        kind = "tv",
                        isAdmin = true,
                        maxPegi = null,
                    ),
                appVersion = "0.4.0",
                hasToken = true,
                serverReachable = true,
            )

        assertEquals("Admin", content.adminLabel)
        assertEquals("No limit", content.ageLimitLabel)
    }

    @Test
    fun buildSettingsContent_nonAdminWithoutCapShowsNoLimit() {
        val content =
            buildSettingsContent(
                serverUrl = "https://192.168.1.9:32400",
                serverInfo = null,
                ownDevice =
                    DeviceDto(
                        id = "tv-self",
                        name = "Living room TV",
                        kind = "tv",
                        isAdmin = false,
                        maxPegi = null,
                    ),
                appVersion = "0.4.0",
                hasToken = true,
                serverReachable = false,
            )

        assertEquals("Not admin", content.adminLabel)
        assertEquals("No limit", content.ageLimitLabel)
    }

    @Test
    fun buildSettingsContent_neverExposesTokenValue() {
        val server =
            buildSettingsContent(
                serverUrl = "https://192.168.1.9:32400",
                serverInfo = null,
                ownDevice = null,
                appVersion = "0.4.0",
                hasToken = true,
                serverReachable = false,
            )
        assertFalse(server.tokenValueVisible)
    }

    @Test
    fun watchPrefs_hideUntickedWhenTicksExistAndShowAllOff() {
        val netflix =
            WatchProviderDto(
                providerId = 8,
                name = "Netflix",
                monetization = "flatrate",
                displayPriority = 1,
            )
        val cosmote =
            WatchProviderDto(
                providerId = 531,
                name = "Cosmote TV",
                monetization = "flatrate",
                displayPriority = 2,
            )
        val split =
            splitWatchProvidersForDisplay(
                listOf(netflix, cosmote),
                WatchOnPreferences(
                    subscribedProviderIds = setOf(8),
                    showAllServices = false,
                ),
            )
        assertEquals(listOf(netflix), split.visible)
        assertEquals(listOf("Cosmote TV"), split.hiddenForNote.map { it.name })
    }
}
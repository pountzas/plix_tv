package tv.plix.pairing

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlinx.coroutines.test.runTest
import tv.plix.api.PairingComplete
import tv.plix.capabilities.TvCapabilities

class PairingRepositoryTest {
    private val capabilities = { TvCapabilities.report { true } }
    private val testCert = "a".repeat(64)

    @Test
    fun pair_callsApiWithDeviceKindTv_andSavesToken() = runTest {
        val api = FakePlixApi(PairingComplete(deviceId = "dev1", token = "tok", certSha256 = testCert))
        val tokenStore = FakeTokenStore()
        val repository = PairingRepository(
            api = api,
            tokenStore = tokenStore,
            baseUrl = "https://192.168.1.9:32400",
            capabilities = capabilities,
        )

        repository.pair(pin = "123456", deviceName = "Living room TV")

        assertEquals("123456", api.lastPin)
        assertEquals("Living room TV", api.lastDeviceName)
        assertEquals("tv", api.lastDeviceKind)
        val saved = tokenStore.read()
        assertEquals("tok", saved?.token)
        assertEquals("dev1", saved?.deviceId)
        assertEquals("https://192.168.1.9:32400", saved?.baseUrl)
        assertEquals(testCert, saved?.certSha256)
        assertEquals(
            "https://192.168.1.9:32400",
            resolveServerUrl(
                intentBaseUrl = null,
                storedBaseUrl = saved?.baseUrl,
                defaultBaseUrl = "http://10.0.2.2:32400",
            ),
        )
        assertEquals("dev1", api.reportedCapabilitiesDeviceId)
        assertEquals(TvCapabilities.report { true }, api.reportedCapabilities)
        repository.publishReportedCapabilities()
        assertEquals(1, api.capabilityReportCount)
    }

    @Test
    fun pair_blankDeviceName_fallsBackToLivingRoomTv() = runTest {
        val api = FakePlixApi(PairingComplete(deviceId = "dev1", token = "tok", certSha256 = testCert))
        val tokenStore = FakeTokenStore()
        val repository =
            PairingRepository(
                api = api,
                tokenStore = tokenStore,
                baseUrl = "https://192.168.1.9:32400",
                capabilities = capabilities,
            )

        repository.pair(pin = "123456", deviceName = "   ")

        assertEquals("Living room TV", api.lastDeviceName)
    }

    @Test
    fun pair_keepsTheSavedTokenWhenTheCapabilityReportFails() = runTest {
        val api = FakePlixApi(PairingComplete(deviceId = "dev1", token = "tok", certSha256 = testCert))
        api.failCapabilities = true
        val tokenStore = FakeTokenStore()
        val repository = PairingRepository(
            api = api,
            tokenStore = tokenStore,
            baseUrl = "https://192.168.1.9:32400",
            capabilities = capabilities,
        )

        repository.pair(pin = "123456", deviceName = "Plix TV")

        assertEquals("tok", tokenStore.read()?.token)
        assertEquals("dev1", tokenStore.read()?.deviceId)
    }

    @Test
    fun publishReportedCapabilities_sendsTheProfileForTheStoredDevice() = runTest {
        val api = FakePlixApi(PairingComplete(deviceId = "dev1", token = "tok", certSha256 = testCert))
        val tokenStore = FakeTokenStore()
        tokenStore.save(
            StoredDevice(
                baseUrl = "https://192.168.1.9:32400",
                token = "tok",
                deviceId = "dev1",
                certSha256 = testCert,
            ),
        )
        val repository = PairingRepository(
            api = api,
            tokenStore = tokenStore,
            baseUrl = "https://192.168.1.9:32400",
            capabilities = capabilities,
        )

        repository.publishReportedCapabilities()

        assertEquals("dev1", api.reportedCapabilitiesDeviceId)
        assertEquals(TvCapabilities.report { true }, api.reportedCapabilities)
    }

    @Test
    fun publishReportedCapabilities_skipsADeviceAlreadyReportedByAnotherRepository() = runTest {
        val api = FakePlixApi(PairingComplete(deviceId = "dev1", token = "tok", certSha256 = testCert))
        val tokenStore = FakeTokenStore()
        val memory = ReportedDevice()
        val first = PairingRepository(
            api = api,
            tokenStore = tokenStore,
            baseUrl = "https://192.168.1.9:32400",
            capabilities = capabilities,
            reportedDevice = memory,
        )
        val second = PairingRepository(
            api = api,
            tokenStore = tokenStore,
            baseUrl = "https://192.168.1.9:32400",
            capabilities = capabilities,
            reportedDevice = memory,
        )

        first.pair(pin = "123456", deviceName = "Bedroom TV")
        second.publishReportedCapabilities()

        assertEquals(1, api.capabilityReportCount)
    }
}

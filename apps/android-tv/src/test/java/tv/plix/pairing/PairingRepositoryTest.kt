package tv.plix.pairing

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlinx.coroutines.test.runTest
import tv.plix.api.PairingComplete
import tv.plix.capabilities.TvCapabilities

class PairingRepositoryTest {
    private val capabilities = { TvCapabilities.report { true } }

    @Test
    fun pair_callsApiWithDeviceKindTv_andSavesToken() = runTest {
        val api = FakePlixApi(PairingComplete(deviceId = "dev1", token = "tok"))
        val tokenStore = FakeTokenStore()
        val repository = PairingRepository(
            api = api,
            tokenStore = tokenStore,
            baseUrl = "http://192.168.1.9:32400",
            capabilities = capabilities,
        )

        repository.pair("123456")

        assertEquals("123456", api.lastPin)
        assertEquals("tv", api.lastDeviceKind)
        val saved = tokenStore.read()
        assertEquals("tok", saved?.token)
        assertEquals("dev1", saved?.deviceId)
        assertEquals("http://192.168.1.9:32400", saved?.baseUrl)
        assertEquals(
            "http://192.168.1.9:32400",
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
    fun pair_keepsTheSavedTokenWhenTheCapabilityReportFails() = runTest {
        val api = FakePlixApi(PairingComplete(deviceId = "dev1", token = "tok"))
        api.failCapabilities = true
        val tokenStore = FakeTokenStore()
        val repository = PairingRepository(
            api = api,
            tokenStore = tokenStore,
            baseUrl = "http://192.168.1.9:32400",
            capabilities = capabilities,
        )

        repository.pair("123456")

        assertEquals("tok", tokenStore.read()?.token)
        assertEquals("dev1", tokenStore.read()?.deviceId)
    }

    @Test
    fun publishReportedCapabilities_sendsTheProfileForTheStoredDevice() = runTest {
        val api = FakePlixApi(PairingComplete(deviceId = "dev1", token = "tok"))
        val tokenStore = FakeTokenStore()
        tokenStore.save(
            StoredDevice(
                baseUrl = "http://192.168.1.9:32400",
                token = "tok",
                deviceId = "dev1",
            ),
        )
        val repository = PairingRepository(
            api = api,
            tokenStore = tokenStore,
            baseUrl = "http://192.168.1.9:32400",
            capabilities = capabilities,
        )

        repository.publishReportedCapabilities()

        assertEquals("dev1", api.reportedCapabilitiesDeviceId)
        assertEquals(TvCapabilities.report { true }, api.reportedCapabilities)
    }

    @Test
    fun publishReportedCapabilities_skipsADeviceAlreadyReportedByAnotherRepository() = runTest {
        val api = FakePlixApi(PairingComplete(deviceId = "dev1", token = "tok"))
        val tokenStore = FakeTokenStore()
        val memory = ReportedDevice()
        val first = PairingRepository(
            api = api,
            tokenStore = tokenStore,
            baseUrl = "http://192.168.1.9:32400",
            capabilities = capabilities,
            reportedDevice = memory,
        )
        val second = PairingRepository(
            api = api,
            tokenStore = tokenStore,
            baseUrl = "http://192.168.1.9:32400",
            capabilities = capabilities,
            reportedDevice = memory,
        )

        first.pair("123456")
        second.publishReportedCapabilities()

        assertEquals(1, api.capabilityReportCount)
    }
}

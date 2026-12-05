package tv.plix.pairing

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertFailsWith
import kotlinx.coroutines.test.runTest
import tv.plix.api.PairingComplete
import tv.plix.api.PlixHttpException
import tv.plix.capabilities.TvCapabilities

class PairingRepositoryUnpairTest {
    private val capabilities = { TvCapabilities.report { true } }
    private val testCert = "a".repeat(64)

    @Test
    fun unpair_deletesDeviceOnServerThenClearsToken() = runTest {
        val api = FakePlixApi(PairingComplete(deviceId = "tv-self", token = "tok", certSha256 = testCert))
        val tokenStore = FakeTokenStore()
        tokenStore.save(
            StoredDevice(
                baseUrl = "https://192.168.1.9:32400",
                token = "tok",
                deviceId = "tv-self",
                certSha256 = testCert,
            ),
        )
        val repository =
            PairingRepository(
                api = api,
                tokenStore = tokenStore,
                baseUrl = "https://192.168.1.9:32400",
                capabilities = capabilities,
            )

        repository.unpair()

        assertEquals("tv-self", api.deletedDeviceId)
        assertNull(tokenStore.read())
    }

    @Test
    fun unpair_clearsTokenWhenServerReturns401() = runTest {
        val api = FakePlixApi(PairingComplete(deviceId = "tv-self", token = "tok", certSha256 = testCert))
        api.deleteDeviceHttpCode = 401
        val tokenStore = FakeTokenStore()
        tokenStore.save(
            StoredDevice(
                baseUrl = "https://192.168.1.9:32400",
                token = "tok",
                deviceId = "tv-self",
                certSha256 = testCert,
            ),
        )
        val repository =
            PairingRepository(
                api = api,
                tokenStore = tokenStore,
                baseUrl = "https://192.168.1.9:32400",
                capabilities = capabilities,
            )

        repository.unpair()

        assertEquals("tv-self", api.deletedDeviceId)
        assertNull(tokenStore.read())
    }

    @Test
    fun unpair_propagatesWhenServerDeleteFails() = runTest {
        val api = FakePlixApi(PairingComplete(deviceId = "tv-self", token = "tok", certSha256 = testCert))
        api.deleteDeviceHttpCode = 500
        val tokenStore = FakeTokenStore()
        tokenStore.save(
            StoredDevice(
                baseUrl = "https://192.168.1.9:32400",
                token = "tok",
                deviceId = "tv-self",
                certSha256 = testCert,
            ),
        )
        val repository =
            PairingRepository(
                api = api,
                tokenStore = tokenStore,
                baseUrl = "https://192.168.1.9:32400",
                capabilities = capabilities,
            )

        assertFailsWith<UnpairServerException> {
            repository.unpair()
        }
        assertEquals("tok", tokenStore.read()?.token)
    }

    @Test
    fun forgetOnThisTv_clearsTokenWithoutCallingServer() = runTest {
        val api = FakePlixApi(PairingComplete(deviceId = "tv-self", token = "tok", certSha256 = testCert))
        val tokenStore = FakeTokenStore()
        tokenStore.save(
            StoredDevice(
                baseUrl = "https://192.168.1.9:32400",
                token = "tok",
                deviceId = "tv-self",
                certSha256 = testCert,
            ),
        )
        val repository =
            PairingRepository(
                api = api,
                tokenStore = tokenStore,
                baseUrl = "https://192.168.1.9:32400",
                capabilities = capabilities,
            )

        repository.forgetOnThisTv()

        assertNull(api.deletedDeviceId)
        assertNull(tokenStore.read())
    }
}
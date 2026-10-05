package tv.plix.pairing

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlinx.coroutines.test.runTest
import tv.plix.api.PairingComplete

class PairingRepositoryTest {
    @Test
    fun pair_callsApiWithDeviceKindTv_andSavesToken() = runTest {
        val api = FakePlixApi(PairingComplete(deviceId = "dev1", token = "tok"))
        val tokenStore = FakeTokenStore()
        val repository = PairingRepository(api = api, tokenStore = tokenStore)

        repository.pair("123456")

        assertEquals("123456", api.lastPin)
        assertEquals("tv", api.lastDeviceKind)
        assertEquals("tok", tokenStore.read())
    }
}

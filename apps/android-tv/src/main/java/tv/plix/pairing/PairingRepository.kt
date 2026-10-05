package tv.plix.pairing

import tv.plix.api.PlixApi

class PairingRepository(
    private val api: PlixApi,
    private val tokenStore: TokenStore,
    private val deviceName: String = "Android TV",
) {
    suspend fun pair(pin: String) {
        val result = api.completePairing(
            pin = pin,
            deviceName = deviceName,
            deviceKind = "tv",
        )
        tokenStore.save(result.token)
    }
}

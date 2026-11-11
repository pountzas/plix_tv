package tv.plix.pairing

import tv.plix.api.PlixApi

class PairingRepository(
    private val api: PlixApi,
    private val tokenStore: TokenStore,
    private val baseUrl: String,
    private val deviceName: String = "Android TV",
) {
    suspend fun pair(pin: String) {
        val result = api.completePairing(
            pin = pin,
            deviceName = deviceName,
            deviceKind = "tv",
        )
        tokenStore.save(
            StoredDevice(
                baseUrl = baseUrl,
                token = result.token,
                deviceId = result.deviceId,
            ),
        )
    }
}

fun resolveServerUrl(
    intentBaseUrl: String?,
    storedBaseUrl: String?,
    defaultBaseUrl: String,
): String {
    val fromIntent = intentBaseUrl?.trim().orEmpty()
    if (fromIntent.isNotEmpty()) {
        return fromIntent
    }
    val stored = storedBaseUrl?.trim().orEmpty()
    if (stored.isNotEmpty()) {
        return stored
    }
    return defaultBaseUrl
}

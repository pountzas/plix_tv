package tv.plix.api

import okhttp3.OkHttpClient
import tv.plix.capabilities.ReportedCapabilities
import tv.plix.events.DeviceEventClient
import tv.plix.pairing.PairingRepository
import tv.plix.pairing.ReportedDevice
import tv.plix.pairing.TokenStore
import tv.plix.tls.plixOkHttpClient

class PlixClients(
    initialBaseUrl: String,
    private val tokenStore: TokenStore,
    private val capabilities: () -> ReportedCapabilities,
    private val deviceName: String = "Android TV",
    private val httpClientFactory: (certSha256: String?, trustOnFirstUse: Boolean) -> OkHttpClient =
        ::plixOkHttpClient,
) {
    private val reportedDevice = ReportedDevice()
    var baseUrl: String = ""
        private set

    lateinit var api: PlixApi
        private set

    lateinit var events: DeviceEventClient
        private set

    lateinit var pairing: PairingRepository
        private set

    init {
        applyServerUrl(initialBaseUrl)
    }

    fun applyServerUrl(url: String) {
        val next = normalizeServerUrl(url)
        if (next.isEmpty() || next == baseUrl) {
            return
        }
        baseUrl = next
        val storedPin = tokenStore.read()?.certSha256
        val httpClient =
            httpClientFactory(
                storedPin,
                storedPin.isNullOrBlank(),
            )
        api =
            OkHttpPlixApi(
                baseUrl = next,
                tokenStore = tokenStore,
                capabilities = capabilities,
                client = httpClient,
            )
        events = DeviceEventClient(baseUrl = next, client = httpClient)
        pairing =
            PairingRepository(
                api = api,
                tokenStore = tokenStore,
                baseUrl = next,
                capabilities = capabilities,
                deviceName = deviceName,
                reportedDevice = reportedDevice,
            )
    }
}

internal fun normalizeServerUrl(raw: String): String {
    val trimmed = raw.trim().trimEnd('/')
    if (trimmed.isEmpty()) {
        return ""
    }
    return if (trimmed.contains("://")) trimmed else "https://$trimmed"
}

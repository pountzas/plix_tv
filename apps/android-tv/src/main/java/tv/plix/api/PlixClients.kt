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

    var lastTrustOnFirstUse: Boolean = true
        internal set

    private var activePin: String? = null

    init {
        applyServerUrl(initialBaseUrl)
    }

    fun applyServerUrl(url: String) {
        val next = normalizeServerUrl(url)
        if (next.isEmpty()) {
            return
        }
        val stored = tokenStore.read()
        val storedPin =
            stored
                ?.takeIf { normalizeServerUrl(it.baseUrl) == next }
                ?.certSha256
                ?.takeIf { it.isNotBlank() }
        val trustOnFirstUse = storedPin == null
        if (next == baseUrl && storedPin == activePin) {
            return
        }
        baseUrl = next
        rebuildClients(storedPin, trustOnFirstUse)
    }

    fun refreshTlsFromStore() {
        val stored = tokenStore.read() ?: return
        val pin = stored.certSha256.trim().takeIf { it.isNotEmpty() } ?: return
        val next = normalizeServerUrl(stored.baseUrl)
        if (next.isEmpty()) {
            return
        }
        baseUrl = next
        rebuildClients(pin, trustOnFirstUse = false)
    }

    internal fun rebuildClients(certSha256: String?, trustOnFirstUse: Boolean) {
        activePin = certSha256
        lastTrustOnFirstUse = trustOnFirstUse
        val httpClient = httpClientFactory(certSha256, trustOnFirstUse)
        api =
            OkHttpPlixApi(
                baseUrl = baseUrl,
                tokenStore = tokenStore,
                capabilities = capabilities,
                client = httpClient,
            )
        events = DeviceEventClient(baseUrl = baseUrl, client = httpClient)
        pairing =
            PairingRepository(
                api = api,
                tokenStore = tokenStore,
                baseUrl = baseUrl,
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
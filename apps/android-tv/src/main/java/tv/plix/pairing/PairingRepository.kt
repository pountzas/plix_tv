package tv.plix.pairing

import android.util.Log
import kotlinx.coroutines.CancellationException
import tv.plix.api.PlixApi
import tv.plix.api.PlixHttpException
import tv.plix.capabilities.ReportedCapabilities

/** Device id whose profile was already published, shared across repository instances. */
class ReportedDevice {
    var id: String? = null
}

class UnpairServerException(cause: Throwable) : Exception(cause.message, cause)

class PairingRepository(
    private val api: PlixApi,
    private val tokenStore: TokenStore,
    private val baseUrl: String,
    private val capabilities: () -> ReportedCapabilities,
    private val reportedDevice: ReportedDevice = ReportedDevice(),
) {
    suspend fun pair(
        pin: String,
        deviceName: String,
    ) {
        val result = api.completePairing(
            pin = pin,
            deviceName = deviceName.trim().ifEmpty { DeviceNamePolicy.suggestedName(null) },
            deviceKind = "tv",
        )
        tokenStore.save(
            StoredDevice(
                baseUrl = baseUrl,
                token = result.token,
                deviceId = result.deviceId,
                certSha256 = result.certSha256,
            ),
        )
        try {
            publishReportedCapabilities()
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (error: Exception) {
            logCapabilityReportFailure(error)
        }
    }

    suspend fun publishReportedCapabilities() {
        val stored = tokenStore.read() ?: return
        if (stored.deviceId.isBlank() || reportedDevice.id == stored.deviceId) {
            return
        }
        api.putDeviceCapabilities(stored.deviceId, capabilities())
        reportedDevice.id = stored.deviceId
    }

    suspend fun unpair() {
        val stored = tokenStore.read() ?: return
        try {
            api.deleteDevice(stored.deviceId)
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (error: PlixHttpException) {
            if (error.code != 401 && error.code != 404) {
                throw UnpairServerException(error)
            }
        } catch (error: Exception) {
            throw UnpairServerException(error)
        }
        reportedDevice.id = null
        tokenStore.clear()
    }

    fun forgetOnThisTv() {
        reportedDevice.id = null
        tokenStore.clear()
    }
}

internal fun logCapabilityReportFailure(error: Throwable) {
    try {
        Log.w("PlixTv", "TV capability report failed", error)
    } catch (_: RuntimeException) {
        // android.util.Log is a stub in JVM unit tests.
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

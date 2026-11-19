package tv.plix.ui

import tv.plix.api.DeviceDto
import tv.plix.api.ServerInfoDto

enum class SettingsCategory {
    Server,
    Playback,
    Devices,
    About,
}

data class SettingsContent(
    val serverName: String,
    val serverHeadline: String,
    val serverConnected: Boolean,
    val serverAddress: String,
    val thisTvName: String,
    val thisTvKind: String,
    val tokenStatus: String,
    val tokenValueVisible: Boolean,
    val appVersion: String,
    val apiVersion: String,
)

fun buildSettingsContent(
    serverUrl: String,
    serverInfo: ServerInfoDto?,
    ownDevice: DeviceDto?,
    appVersion: String,
    hasToken: Boolean,
    serverReachable: Boolean,
): SettingsContent {
    val connected = serverReachable && serverInfo != null
    val serverName = serverInfo?.name ?: "Unknown"
    val headline =
        if (serverInfo != null) {
            val status = if (connected) "Connected" else "Unreachable"
            "${serverInfo.name} · Plix TV desktop · media server · $status"
        } else {
            "$serverName · Plix TV desktop · media server · Unreachable"
        }
    val tokenStatus =
        when {
            !hasToken -> "Not saved"
            else -> "Saved on this TV"
        }
    return SettingsContent(
        serverName = serverName,
        serverHeadline = headline,
        serverConnected = connected,
        serverAddress = serverUrl,
        thisTvName = ownDevice?.name ?: "This TV",
        thisTvKind = ownDevice?.kind ?: "tv",
        tokenStatus = tokenStatus,
        tokenValueVisible = false,
        appVersion = appVersion,
        apiVersion = serverInfo?.apiVersion ?: "—",
    )
}
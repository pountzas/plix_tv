package tv.plix.pairing

import java.net.URI

fun hostFromServerUrl(url: String): String? {
    val trimmed = url.trim()
    if (trimmed.isEmpty()) {
        return null
    }
    val withScheme = if (trimmed.contains("://")) trimmed else "https://$trimmed"
    return runCatching { URI(withScheme).host }.getOrNull()?.takeIf { it.isNotBlank() }
}

fun serverCardLabel(url: String, discoveredName: String?): String {
    val name = discoveredName?.trim().orEmpty()
    if (name.isNotEmpty()) {
        return name
    }
    return hostFromServerUrl(url) ?: url
}
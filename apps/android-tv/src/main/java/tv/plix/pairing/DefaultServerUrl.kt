package tv.plix.pairing

const val EMULATOR_LOOPBACK_BASE_URL = "http://10.0.2.2:32400"

fun fallbackBaseUrl(
    isEmulator: Boolean,
    isDebug: Boolean,
): String {
    if (isEmulator && isDebug) {
        return EMULATOR_LOOPBACK_BASE_URL
    }
    return ""
}
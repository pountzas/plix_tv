package tv.plix.pairing

object DeviceNamePolicy {
    private const val DEFAULT_SUGGESTION = "Living room TV"
    private const val GENERATED_PREFIX = "Plix TV"

    fun suggestedName(systemDeviceName: String?): String {
        val trimmed = systemDeviceName?.trim().orEmpty()
        return trimmed.ifEmpty { DEFAULT_SUGGESTION }
    }

    fun resolveOnConfirm(userEntered: String?, fallbackSuggestion: String): String {
        val entered = userEntered?.trim().orEmpty()
        return entered.ifEmpty { fallbackSuggestion }
    }

    fun resolveOnCancel(systemDeviceName: String?, randomSuffix: String): String {
        val trimmed = systemDeviceName?.trim().orEmpty()
        return trimmed.ifEmpty { "$GENERATED_PREFIX $randomSuffix" }
    }
}
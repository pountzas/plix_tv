package tv.plix.pairing

data class PinEntryState(
    val digits: String = "",
) {
    val isComplete: Boolean
        get() = digits.length == PIN_LENGTH

    val canSubmit: Boolean
        get() = isComplete

    fun appendDigit(char: Char): PinEntryState {
        if (!char.isDigit() || digits.length >= PIN_LENGTH) {
            return this
        }
        return copy(digits = digits + char)
    }

    fun backspace(): PinEntryState {
        if (digits.isEmpty()) {
            return this
        }
        return copy(digits = digits.dropLast(1))
    }

    fun clear(): PinEntryState = PinEntryState()

    companion object {
        const val PIN_LENGTH = 6
    }
}
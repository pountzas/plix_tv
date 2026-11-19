package tv.plix.pairing

class ServerUrlSelection(
    initial: String,
) {
    @Volatile
    var url: String = initial
        private set

    @Volatile
    var manual: Boolean = false
        private set

    @Volatile
    var discoveredName: String? = null
        private set

    @Volatile
    private var pairing: Boolean = false

    fun onDiscovered(
        found: String,
        displayName: String? = null,
    ) {
        if (manual || pairing) {
            return
        }
        url = found
        if (!displayName.isNullOrBlank()) {
            discoveredName = displayName
        }
    }

    fun onManual(typed: String) {
        if (pairing) {
            return
        }
        manual = true
        url = typed
    }

    fun beginPairing() {
        pairing = true
    }

    fun pairingFailed() {
        pairing = false
    }

    fun onPaired(storedUrl: String) {
        url = storedUrl
    }

    fun reset() {
        manual = false
        pairing = false
        discoveredName = null
    }
}

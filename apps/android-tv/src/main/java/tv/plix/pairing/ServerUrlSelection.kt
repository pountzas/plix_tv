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
    private var pairing: Boolean = false

    fun onDiscovered(found: String) {
        if (manual || pairing) {
            return
        }
        url = found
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
    }
}

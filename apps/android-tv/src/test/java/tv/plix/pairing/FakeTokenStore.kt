package tv.plix.pairing

class FakeTokenStore : TokenStore {
    private var device: StoredDevice? = null

    override fun save(device: StoredDevice) {
        this.device = device
    }

    override fun read(): StoredDevice? = device

    override fun clear() {
        device = null
    }
}

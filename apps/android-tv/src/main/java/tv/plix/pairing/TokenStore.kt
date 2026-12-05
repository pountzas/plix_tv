package tv.plix.pairing

interface TokenStore {
    fun save(device: StoredDevice)

    fun read(): StoredDevice?

    fun clear()
}

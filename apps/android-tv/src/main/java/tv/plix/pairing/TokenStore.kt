package tv.plix.pairing

interface TokenStore {
    fun save(token: String)

    fun read(): String?

    fun clear()
}

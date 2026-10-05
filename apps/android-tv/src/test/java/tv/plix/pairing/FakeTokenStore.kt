package tv.plix.pairing

class FakeTokenStore : TokenStore {
    private var token: String? = null

    override fun save(token: String) {
        this.token = token
    }

    override fun read(): String? = token

    override fun clear() {
        token = null
    }
}

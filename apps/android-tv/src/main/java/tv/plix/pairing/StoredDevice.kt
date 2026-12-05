package tv.plix.pairing

data class StoredDevice(
    val baseUrl: String,
    val token: String,
    val deviceId: String,
    val certSha256: String,
)

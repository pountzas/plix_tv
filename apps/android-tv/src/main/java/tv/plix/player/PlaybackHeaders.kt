package tv.plix.player

fun playbackHttpHeaders(token: String?): Map<String, String> =
    if (token.isNullOrBlank()) {
        emptyMap()
    } else {
        mapOf("Authorization" to "Bearer $token")
    }

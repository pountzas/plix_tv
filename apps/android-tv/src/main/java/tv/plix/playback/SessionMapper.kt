package tv.plix.playback

fun mapSession(
    jsonMode: String,
    url: String?,
    reason: String?,
    baseUrl: String,
): PlaybackDecision {
    return when (PlaybackMode.fromJson(jsonMode)) {
        PlaybackMode.DirectPlay -> {
            require(!url.isNullOrBlank()) { "direct_play requires url" }
            PlaybackDecision.DirectPlay(resolvePlaybackUrl(baseUrl, url))
        }
        PlaybackMode.Unavailable -> PlaybackDecision.Unavailable(reason ?: "unavailable")
        PlaybackMode.Transcode -> PlaybackDecision.Unsupported("slice6")
    }
}

private fun resolvePlaybackUrl(baseUrl: String, url: String): String {
    if (url.startsWith("http://") || url.startsWith("https://")) {
        return url
    }
    val base = baseUrl.trimEnd('/')
    return if (url.startsWith("/")) "$base$url" else "$base/$url"
}

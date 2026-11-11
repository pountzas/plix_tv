package tv.plix.playback

enum class PlaybackMode {
    DirectPlay,
    Unavailable,
    Transcode,
    ;

    companion object {
        fun fromJson(jsonMode: String): PlaybackMode =
            when (jsonMode) {
                "direct_play" -> DirectPlay
                "unavailable" -> Unavailable
                "transcode" -> Transcode
                else -> error("Unknown playback mode: $jsonMode")
            }
    }
}

sealed class PlaybackDecision {
    data class DirectPlay(val url: String) : PlaybackDecision()

    data class Unavailable(val reason: String) : PlaybackDecision()

    data class Unsupported(val reason: String) : PlaybackDecision()
}

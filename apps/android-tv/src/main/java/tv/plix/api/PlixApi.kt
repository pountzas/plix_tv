package tv.plix.api

data class PairingComplete(val deviceId: String, val token: String)

interface PlixApi {
    suspend fun completePairing(pin: String, deviceName: String, deviceKind: String): PairingComplete

    suspend fun listMovies(): List<MovieDto>

    suspend fun createPlaybackSession(mediaId: String, mediaKind: String): PlaybackSessionDto

    suspend fun deletePlaybackSession(sessionId: String)

    suspend fun putSessionPosition(sessionId: String, positionMs: Long)
}

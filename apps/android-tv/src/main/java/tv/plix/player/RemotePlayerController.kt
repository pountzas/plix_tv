package tv.plix.player

/** Routes remote events to the live player. Call only on the main thread. */
class RemotePlayerController(
    private val onPlay: (url: String, sessionId: String?, startPositionMs: Long) -> Unit,
    private val onStop: () -> Unit,
) : MediaPlayer {
    private var active: MediaPlayer? = null
    private var currentSessionId: String? = null
    private var pendingSeekMs: Long? = null
    private var pendingPaused: Boolean? = null

    /** Record the session the TV is showing, including TV-initiated playback. */
    fun showing(sessionId: String?) {
        currentSessionId = sessionId
    }

    /** Call after the player has loaded the current item. */
    fun attach(player: MediaPlayer) {
        active = player
        pendingSeekMs?.let { player.seekMs(it) }
        when (pendingPaused) {
            true -> player.pause()
            false -> player.resume()
            null -> Unit
        }
        clearPending()
    }

    fun detach(player: MediaPlayer) {
        if (active === player) {
            active = null
            currentSessionId = null
        }
    }

    override fun load(url: String, sessionId: String?, startPositionMs: Long) {
        active = null
        clearPending()
        currentSessionId = sessionId
        onPlay(url, sessionId, startPositionMs)
    }

    override fun pause() {
        val player = active
        if (player != null) player.pause() else pendingPaused = true
    }

    override fun resume() {
        val player = active
        if (player != null) player.resume() else pendingPaused = false
    }

    override fun seekMs(positionMs: Long) {
        val player = active
        if (player != null) player.seekMs(positionMs) else pendingSeekMs = positionMs
    }

    override fun stop(sessionId: String?) {
        if (sessionId != null && sessionId != currentSessionId) {
            return
        }
        active?.stop()
        clearPending()
        currentSessionId = null
        onStop()
    }

    override fun availableAudioTracks(): List<PlayerAudioTrack> = active?.availableAudioTracks().orEmpty()

    override fun availableSubtitleTracks(): List<PlayerSubtitleTrack> =
        active?.availableSubtitleTracks().orEmpty()

    override fun selectedAudioTrack(): PlayerAudioTrack? = active?.selectedAudioTrack()

    override fun selectedSubtitleTrack(): PlayerSubtitleTrack? = active?.selectedSubtitleTrack()

    override fun setAudioTrack(track: PlayerAudioTrack) {
        active?.setAudioTrack(track)
    }

    override fun setSubtitleTrack(track: PlayerSubtitleTrack?) {
        active?.setSubtitleTrack(track)
    }

    private fun clearPending() {
        pendingSeekMs = null
        pendingPaused = null
    }
}

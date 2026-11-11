package tv.plix.player

/** Routes remote events to the live player. Call only on the main thread. */
class RemotePlayerController(
    private val onPlay: (url: String, sessionId: String?, startPositionMs: Long) -> Unit,
    private val onStop: () -> Unit,
) : MediaPlayer {
    private var active: MediaPlayer? = null
    private var pendingSeekMs: Long? = null
    private var pendingPaused: Boolean? = null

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
        if (active === player) active = null
    }

    override fun load(url: String, sessionId: String?, startPositionMs: Long) {
        active = null
        clearPending()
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

    override fun stop() {
        active?.stop()
        clearPending()
        onStop()
    }

    private fun clearPending() {
        pendingSeekMs = null
        pendingPaused = null
    }
}

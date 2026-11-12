package tv.plix.player

interface MediaPlayer {
    fun load(url: String, sessionId: String?, startPositionMs: Long)

    fun pause()

    fun resume()

    fun seekMs(positionMs: Long)

    fun stop(sessionId: String? = null)
}

class FakeMediaPlayer : MediaPlayer {
    var lastUrl: String? = null
        private set

    var lastSessionId: String? = null
        private set

    var lastStartPositionMs: Long? = null
        private set

    var stopped: Boolean = false
        private set

    var lastStopSessionId: String? = null
        private set

    var paused: Boolean = false
        private set

    var resumed: Boolean = false
        private set

    var lastSeekMs: Long? = null
        private set

    override fun load(url: String, sessionId: String?, startPositionMs: Long) {
        lastUrl = url
        lastSessionId = sessionId
        lastStartPositionMs = startPositionMs
    }

    override fun pause() {
        paused = true
    }

    override fun resume() {
        resumed = true
    }

    override fun seekMs(positionMs: Long) {
        lastSeekMs = positionMs
    }

    override fun stop(sessionId: String?) {
        stopped = true
        lastStopSessionId = sessionId
    }
}

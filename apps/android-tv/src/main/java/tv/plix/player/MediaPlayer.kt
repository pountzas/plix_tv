package tv.plix.player

interface MediaPlayer {
    fun load(url: String)
    fun pause()
    fun resume()
    fun seekMs(positionMs: Long)
}

class FakeMediaPlayer : MediaPlayer {
    var lastUrl: String? = null
        private set

    override fun load(url: String) {
        lastUrl = url
    }

    override fun pause() {}

    override fun resume() {}

    override fun seekMs(positionMs: Long) {}
}

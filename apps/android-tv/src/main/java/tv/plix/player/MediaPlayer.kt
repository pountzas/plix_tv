package tv.plix.player

interface MediaPlayer {
    fun load(url: String, sessionId: String?, startPositionMs: Long)

    fun pause()

    fun resume()

    fun seekMs(positionMs: Long)

    fun stop(sessionId: String? = null)

    fun availableAudioTracks(): List<PlayerAudioTrack> = emptyList()

    fun availableSubtitleTracks(): List<PlayerSubtitleTrack> = emptyList()

    fun selectedAudioTrack(): PlayerAudioTrack? = null

    fun selectedSubtitleTrack(): PlayerSubtitleTrack? = null

    fun setAudioTrack(track: PlayerAudioTrack) {}

    fun setSubtitleTrack(track: PlayerSubtitleTrack?) {}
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

    private var audioTracks: List<PlayerAudioTrack> = emptyList()
    private var subtitleTracks: List<PlayerSubtitleTrack> = emptyList()
    private var selectedAudio: PlayerAudioTrack? = null
    private var selectedSubtitle: PlayerSubtitleTrack? = null

    fun setAvailableAudioTracks(tracks: List<PlayerAudioTrack>) {
        audioTracks = tracks
    }

    fun setAvailableSubtitleTracks(tracks: List<PlayerSubtitleTrack>) {
        subtitleTracks = tracks
    }

    override fun availableAudioTracks(): List<PlayerAudioTrack> = audioTracks

    override fun availableSubtitleTracks(): List<PlayerSubtitleTrack> = subtitleTracks

    override fun selectedAudioTrack(): PlayerAudioTrack? = selectedAudio

    override fun selectedSubtitleTrack(): PlayerSubtitleTrack? = selectedSubtitle

    override fun setAudioTrack(track: PlayerAudioTrack) {
        selectedAudio = track
    }

    override fun setSubtitleTrack(track: PlayerSubtitleTrack?) {
        selectedSubtitle = track
    }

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

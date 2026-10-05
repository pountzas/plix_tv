package tv.plix.player

/**
 * Thin production adapter for Jetpack Media3 / ExoPlayer.
 *
 * Real wiring needs an Android `Context` and AGP (not this Kotlin JVM module):
 * ```
 * val player = ExoPlayer.Builder(context).build()
 * player.setMediaItem(MediaItem.fromUri(url))
 * player.prepare()
 * player.play()
 * // pause() / play() / seekTo(positionMs)
 * ```
 * Docs: https://developer.android.com/media/media3/exoplayer/hello-world
 *
 * Convert `:android-tv` to an Android library/application before replacing these stubs.
 */
class Media3Player : MediaPlayer {
    override fun load(url: String) {
        error("Media3Player requires Android runtime (ExoPlayer.Builder + MediaItem.fromUri)")
    }

    override fun pause() {
        error("Media3Player requires Android runtime (player.pause)")
    }

    override fun resume() {
        error("Media3Player requires Android runtime (player.play)")
    }

    override fun seekMs(positionMs: Long) {
        error("Media3Player requires Android runtime (player.seekTo)")
    }
}

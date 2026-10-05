package tv.plix.ui

import tv.plix.player.MediaPlayer

/**
 * Compose for TV player screen (stub until AGP + Media3 UI).
 *
 * Intended Compose + Media3 wiring:
 * ```
 * // media3-ui-compose PlayerSurface, or PlayerView via AndroidView for D-pad:
 * AndroidView(
 *   modifier = Modifier.focusable().onKeyEvent {
 *     playerView.dispatchKeyEvent(it.nativeKeyEvent)
 *   },
 *   factory = { playerView },
 * )
 * // Or: PlayerSurface(player = exoPlayer) from media3-ui-compose
 * ```
 * Docs:
 * - https://developer.android.com/media/media3/ui/androidtv
 * - https://developer.android.com/media/media3/ui/overview (media3-ui-compose)
 *
 * This JVM seam drives [MediaPlayer] so Slice 5 can call [onDevicePlay] without Compose runtime.
 */
class PlayerScreen(
    private val player: MediaPlayer,
) {
    fun play(url: String) {
        player.load(url)
    }

    fun pause() {
        player.pause()
    }

    fun resume() {
        player.resume()
    }

    fun seekMs(positionMs: Long) {
        player.seekMs(positionMs)
    }

    fun stop() {
        // MediaPlayer has no stop; pause is the closest local seam until AGP ExoPlayer.stop().
        player.pause()
    }
}

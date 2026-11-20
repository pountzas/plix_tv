package tv.plix.player

import android.content.Context
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.Player
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import tv.plix.tls.plixHttpDataSourceFactory
import tv.plix.tls.requireCertPin

/**
 * Production [MediaPlayer] backed by Media3 ExoPlayer.
 *
 * Docs: https://developer.android.com/media/media3/exoplayer/hello-world
 */
@androidx.media3.common.util.UnstableApi
class Media3Player(
    context: Context,
    authToken: String?,
    certSha256: String?,
) : MediaPlayer {
    private val dataSourceFactory =
        plixHttpDataSourceFactory(
            certSha256 = requireCertPin(certSha256),
            authToken = authToken,
            trustOnFirstUse = false,
        )

    val exoPlayer: ExoPlayer =
        ExoPlayer.Builder(context.applicationContext)
            .setMediaSourceFactory(DefaultMediaSourceFactory(dataSourceFactory))
            .build()

    val player: Player
        get() = exoPlayer

    override fun load(url: String, sessionId: String?, startPositionMs: Long) {
        val item =
            if (url.contains("/transcode/") || url.endsWith(".m3u8")) {
                MediaItem.Builder().setUri(url).setMimeType(MimeTypes.APPLICATION_M3U8).build()
            } else {
                MediaItem.fromUri(url)
            }
        exoPlayer.setMediaItem(item, startPositionMs)
        exoPlayer.prepare()
        exoPlayer.play()
    }

    override fun pause() {
        exoPlayer.pause()
    }

    override fun resume() {
        exoPlayer.play()
    }

    override fun seekMs(positionMs: Long) {
        exoPlayer.seekTo(positionMs)
    }

    fun currentPositionMs(): Long = exoPlayer.currentPosition.coerceAtLeast(0L)

    fun durationMs(): Long = coerceMediaDurationMs(exoPlayer.duration)

    override fun stop(sessionId: String?) {
        exoPlayer.stop()
        exoPlayer.clearMediaItems()
    }

    fun release() {
        exoPlayer.release()
    }
}

fun coerceMediaDurationMs(rawDuration: Long): Long =
    if (rawDuration == C.TIME_UNSET || rawDuration < 0L) {
        0L
    } else {
        rawDuration
    }

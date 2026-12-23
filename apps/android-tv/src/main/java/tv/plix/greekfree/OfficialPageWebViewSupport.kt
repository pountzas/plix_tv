package tv.plix.greekfree

import java.net.URI
import tv.plix.api.GreekFreeTvPlayerSelectorConfigDto

const val DEFAULT_OFFICIAL_PAGE_PLAY_SELECTOR =
    """button[aria-label*="play" i], .play-btn, .vjs-big-play-button, [data-testid*="play"]"""

fun isHttpOrHttpsUrl(url: String): Boolean {
    val scheme =
        try {
            URI(url).scheme?.lowercase()
        } catch (_: Exception) {
            null
        }
    return scheme == "http" || scheme == "https"
}

internal fun jsStringLiteral(value: String): String =
    "\"" + value.replace("\\", "\\\\").replace("\"", "\\\"") + "\""

fun officialPagePlaySelectorForChannel(
    channelId: String,
    selectorConfig: GreekFreeTvPlayerSelectorConfigDto?,
): String {
    val fromServer =
        selectorConfig?.channels?.get(channelId)?.officialPagePlaySelector?.takeIf { it.isNotBlank() }
    return fromServer ?: DEFAULT_OFFICIAL_PAGE_PLAY_SELECTOR
}

fun buildOfficialPageAutoplayScript(playSelector: String): String {
    val selectorJs = jsStringLiteral(playSelector)
    return """
        (function() {
          var play = document.querySelector($selectorJs);
          if (play) { play.click(); }
          var video = document.querySelector('video');
          if (video) {
            try { video.play(); } catch (e) {}
            if (video.requestFullscreen) { video.requestFullscreen(); }
          }
          function tick() {
            var v = document.querySelector('video');
            if (v && !v.paused && v.readyState >= 2 && window.PlixOfficialPage) {
              PlixOfficialPage.notifyPlaybackStarted();
            }
          }
          setInterval(tick, 1000);
        })();
        """.trimIndent()
}
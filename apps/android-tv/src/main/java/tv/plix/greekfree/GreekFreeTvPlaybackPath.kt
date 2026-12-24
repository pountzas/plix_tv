package tv.plix.greekfree

import tv.plix.api.GreekFreeTvPlayerSelectorConfigDto

enum class GreekFreeTvPlaybackPath {
    Hidden,
    LibraryMedia3,
    OfficialWebView,
    OfficialHandoff,
    BrowserFallback,
}

fun greekFreeTvLibraryVisible(watchRegion: String): Boolean = watchRegion.uppercase() == "GR"

fun resolveGreekFreeTvPlaybackPath(
    watchRegion: String,
    channelId: String,
    selectorConfig: GreekFreeTvPlayerSelectorConfigDto?,
): GreekFreeTvPlaybackPath {
    if (!greekFreeTvLibraryVisible(watchRegion)) {
        return GreekFreeTvPlaybackPath.Hidden
    }
    val entry = selectorConfig?.channels?.get(channelId) ?: return GreekFreeTvPlaybackPath.BrowserFallback
    return when (entry.playMode) {
        "handoff" -> GreekFreeTvPlaybackPath.OfficialHandoff
        "webview" -> GreekFreeTvPlaybackPath.OfficialWebView
        else -> GreekFreeTvPlaybackPath.BrowserFallback
    }
}

fun resolveLibraryPlaybackPath(
    mediaId: String,
    greekTitleIds: Set<String>,
): GreekFreeTvPlaybackPath {
    if (mediaId in greekTitleIds) {
        return GreekFreeTvPlaybackPath.OfficialWebView
    }
    return GreekFreeTvPlaybackPath.LibraryMedia3
}

fun handoffPackageForChannel(
    channelId: String,
    selectorConfig: GreekFreeTvPlayerSelectorConfigDto?,
): String? = selectorConfig?.channels?.get(channelId)?.androidTvAppPackage
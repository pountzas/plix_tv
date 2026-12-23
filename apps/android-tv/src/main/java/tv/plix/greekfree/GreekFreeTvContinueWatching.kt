package tv.plix.greekfree

import tv.plix.api.ContinueWatchingItemDto

data class SplitContinueWatching(
    val local: List<ContinueWatchingItemDto>,
    val greekOfficial: List<ContinueWatchingItemDto>,
)

fun splitContinueWatching(
    items: List<ContinueWatchingItemDto>,
    greekTitleIds: Set<String>,
    greekLibraryVisible: Boolean,
): SplitContinueWatching {
    val local = mutableListOf<ContinueWatchingItemDto>()
    val greek = mutableListOf<ContinueWatchingItemDto>()
    for (item in items) {
        val isOfficial = item.progressMode == "opened" || item.mediaId in greekTitleIds
        if (isOfficial) {
            if (greekLibraryVisible) {
                greek += item
            }
        } else {
            local += item
        }
    }
    return SplitContinueWatching(local = local, greekOfficial = greek)
}
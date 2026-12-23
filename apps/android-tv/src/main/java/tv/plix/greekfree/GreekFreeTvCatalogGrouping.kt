package tv.plix.greekfree

import tv.plix.api.GreekFreeTvChannelDto

data class GreekFreeTvShowGroup(
    val channelId: String,
    val showTitle: String,
    val episodes: List<GreekFreeTvChannelDto>,
)

private val showTitleSplitRegex = Regex("""\s[-–|]\s""")

fun greekShowTitleFromEpisodeTitle(title: String): String {
    val split = showTitleSplitRegex.split(title, limit = 2)
    return split.first().trim().ifBlank { title }
}

fun groupGreekFreeTvShows(titles: List<GreekFreeTvChannelDto>): List<GreekFreeTvShowGroup> {
    val grouped = linkedMapOf<Pair<String, String>, MutableList<GreekFreeTvChannelDto>>()
    for (title in titles) {
        val showTitle = greekShowTitleFromEpisodeTitle(title.title)
        val key = title.channelId to showTitle
        grouped.getOrPut(key) { mutableListOf() }.add(title)
    }
    return grouped.map { (key, episodes) ->
        GreekFreeTvShowGroup(
            channelId = key.first,
            showTitle = key.second,
            episodes = episodes.sortedBy { it.title },
        )
    }.sortedWith(compareBy({ it.channelId }, { it.showTitle }))
}

fun resumeGreekFreeTvEpisodeId(
    group: GreekFreeTvShowGroup,
    continueWatchingIdsInOrder: List<String>,
): String? {
    val candidates = group.episodes.filterNot { it.watched }
    if (candidates.isEmpty()) {
        return null
    }
    val byId = candidates.associateBy { it.id }
    return continueWatchingIdsInOrder.firstNotNullOfOrNull { id -> byId[id]?.id }
        ?: candidates.first().id
}

fun greekChannelDisplayName(channelId: String): String =
    when (channelId.lowercase()) {
        "mega" -> "MEGA"
        "open" -> "OPEN"
        "alpha" -> "Alpha"
        "star" -> "Star"
        "skai" -> "Skai"
        "ant1" -> "ANT1"
        "ertflix" -> "ERTFLIX"
        else -> channelId.uppercase()
    }
package tv.plix.greekfree

import kotlin.test.Test
import kotlin.test.assertEquals
import tv.plix.api.GreekFreeTvChannelDto

class GreekFreeTvCatalogGroupingTest {
    @Test
    fun groupTitlesByShow_splitsEpisodeSuffix() {
        val titles =
            listOf(
                channel("1", "mega", "Agios Erotas - Episode 5"),
                channel("2", "mega", "Agios Erotas - Episode 6"),
                channel("3", "open", "News"),
            )
        val groups = groupGreekFreeTvShows(titles)
        assertEquals(1, groups.count { it.channelId == "mega" })
        assertEquals(
            "Agios Erotas",
            groups.single { it.showTitle == "Agios Erotas" }.showTitle,
        )
        assertEquals(2, groups.single { it.showTitle == "Agios Erotas" }.episodes.size)
    }

    @Test
    fun resumeEpisode_prefersContinueWatchingId() {
        val episodes =
            listOf(
                channel("a", "mega", "Show - Ep 1", watched = false),
                channel("b", "mega", "Show - Ep 2", watched = false),
            )
        val group =
            GreekFreeTvShowGroup(
                channelId = "mega",
                showTitle = "Show",
                episodes = episodes,
            )
        assertEquals("b", resumeGreekFreeTvEpisodeId(group, continueWatchingIdsInOrder = listOf("b")))
    }

    @Test
    fun resumeEpisode_skipsWatched() {
        val episodes =
            listOf(
                channel("a", "mega", "Show - Ep 1", watched = true),
                channel("b", "mega", "Show - Ep 2", watched = false),
            )
        val group =
            GreekFreeTvShowGroup(
                channelId = "mega",
                showTitle = "Show",
                episodes = episodes,
            )
        assertEquals("b", resumeGreekFreeTvEpisodeId(group, continueWatchingIdsInOrder = emptyList()))
    }

    @Test
    fun resumeEpisode_prefersMostRecentlyOpenedContinueWatchingOrder() {
        val episodes =
            listOf(
                channel("a", "mega", "Show - Ep 1", watched = false),
                channel("b", "mega", "Show - Ep 2", watched = false),
            )
        val group =
            GreekFreeTvShowGroup(
                channelId = "mega",
                showTitle = "Show",
                episodes = episodes,
            )
        assertEquals(
            "b",
            resumeGreekFreeTvEpisodeId(group, continueWatchingIdsInOrder = listOf("b", "a")),
        )
    }

    private fun channel(
        id: String,
        channelId: String,
        title: String,
        watched: Boolean = false,
    ): GreekFreeTvChannelDto =
        GreekFreeTvChannelDto(
            id = id,
            libraryId = "lib",
            channelId = channelId,
            title = title,
            officialPageUrl = "https://example.test/$id",
            watched = watched,
        )
}
package tv.plix.ui

import kotlin.test.Test
import kotlin.test.assertEquals
import tv.plix.api.EpisodeDto

class EpisodePlayRowsTest {
    @Test
    fun episodePlayRows_startsBearEpisodeWithEpisodeKind() {
        val rows =
            episodePlayRows(
                listOf(
                    EpisodeDto(
                        id = "ep-bear",
                        seasonNumber = 2,
                        episodeNumber = 4,
                        title = null,
                    ),
                ),
            )

        assertEquals("ep-bear", rows.single().mediaId)
        assertEquals("episode", rows.single().mediaKind)
        assertEquals(2, rows.single().seasonNumber)
        assertEquals("S2 E4", rows.single().label)
    }

    @Test
    fun seasonSections_groupsEpisodesUnderSeasonHeadings() {
        val sections =
            seasonSections(
                listOf(
                    EpisodeDto(id = "ep-pilot", seasonNumber = 1, episodeNumber = 1, title = "Pilot"),
                    EpisodeDto(id = "ep-bear", seasonNumber = 2, episodeNumber = 4, title = null),
                ),
            )

        assertEquals(listOf(1, 2), sections.map { it.seasonNumber })
        assertEquals(listOf("Season 1", "Season 2"), sections.map { it.heading })
        assertEquals("S1 E1 Pilot", sections[0].episodes.single().label)
        assertEquals("episode", sections[1].episodes.single().mediaKind)
    }
}

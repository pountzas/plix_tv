package tv.plix.ui

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue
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
        assertNull(rows.single().progressTag)
    }

    @Test
    fun episodePlayRows_includesProgressTagAndStartPosition() {
        val rows =
            episodePlayRows(
                listOf(
                    EpisodeDto(
                        id = "ep-bear",
                        seasonNumber = 2,
                        episodeNumber = 4,
                        title = "Forks",
                        progressMs = 680_000,
                        durationMs = 1_360_000,
                    ),
                ),
            )

        assertEquals("11:20 left", rows.single().progressTag)
        assertEquals(680_000L, rows.single().startPositionMs)
    }

    @Test
    fun episodePlayRows_marksMissingEpisodeWithoutPlayback() {
        val rows =
            episodePlayRows(
                listOf(
                    EpisodeDto(
                        id = "ep-missing",
                        seasonNumber = 2,
                        episodeNumber = 5,
                        title = "Braciole",
                        missing = true,
                    ),
                ),
            )

        assertEquals("Missing", rows.single().progressTag)
        assertTrue(rows.single().missing)
        assertFalse(shouldRequestPlayback(rows.single()))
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

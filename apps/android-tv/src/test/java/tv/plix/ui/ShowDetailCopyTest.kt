package tv.plix.ui

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import tv.plix.api.EpisodeDto
import tv.plix.api.SeasonSummaryDto

class ShowDetailCopyTest {
    private val sampleEpisodes =
        listOf(
            EpisodeDto(
                id = "ep-s1e1",
                seasonNumber = 1,
                episodeNumber = 1,
                title = "Pilot",
            ),
            EpisodeDto(
                id = "ep-s1e2",
                seasonNumber = 1,
                episodeNumber = 2,
                title = null,
                watched = true,
            ),
            EpisodeDto(
                id = "ep-s2e4",
                seasonNumber = 2,
                episodeNumber = 4,
                title = "Forks",
                progressMs = 90_000,
                durationMs = 3_600_000,
            ),
        )

    @Test
    fun formatShowMeta_combinesSeasonAndEpisodeCounts() {
        assertEquals("3 seasons · 28 episodes", formatShowMeta(3, 28))
        assertEquals("3 seasons · 24/28 episodes", formatShowMeta(3, 24, 28))
        assertEquals("1 season · 1 episode", formatShowMeta(1, 1))
    }

    @Test
    fun showExpectedEpisodeCount_usesShowListWhileDetailPending() {
        assertEquals(
            28,
            showExpectedEpisodeCount(
                detailExpected = null,
                showOnDiskEpisodeCount = 24,
                showExpectedEpisodeCount = 28,
            ),
        )
    }

    @Test
    fun seasonTabLabel_mentionsMissingEpisodesInSeason() {
        val season =
            SeasonSummaryDto(
                seasonNumber = 2,
                episodeCount = 7,
                expectedEpisodeCount = 8,
            )
        assertEquals("Season 2\n1 missing", seasonTabLabel(2, season))
        assertEquals("Season 1", seasonTabLabel(1, season.copy(seasonNumber = 1, episodeCount = 8)))
    }

    @Test
    fun episodeProgressTag_showsWatchedOrClockTimeLeft() {
        assertEquals("Watched", episodeProgressTag(sampleEpisodes[1]))
        assertNull(episodeProgressTag(sampleEpisodes[0]))
        assertEquals("58:30 left", episodeProgressTag(sampleEpisodes[2]))
        assertNull(
            episodeProgressTag(
                sampleEpisodes[2].copy(durationMs = null),
            ),
        )
    }

    @Test
    fun resumeButtonLabel_includesSeasonEpisodeAndTitle() {
        assertEquals("Resume S2 · E4 'Forks'", resumeButtonLabel(sampleEpisodes[2]))
        assertEquals("Resume S1 · E2", resumeButtonLabel(sampleEpisodes[1]))
    }

    @Test
    fun findEpisodeById_andFirstEpisode() {
        assertEquals(4, findEpisodeById(sampleEpisodes, "ep-s2e4")?.episodeNumber)
        assertNull(findEpisodeById(sampleEpisodes, "missing"))
        assertEquals("ep-s1e1", firstEpisode(sampleEpisodes)?.id)
        val withMissing =
            sampleEpisodes +
                EpisodeDto(
                    id = "ep-s1e3",
                    seasonNumber = 1,
                    episodeNumber = 3,
                    title = "Gap",
                    missing = true,
                )
        assertNull(findEpisodeById(withMissing, "ep-s1e3"))
        assertEquals("ep-s1e1", firstEpisode(withMissing)?.id)
    }

    @Test
    fun seasonNumbersFromShow_prefersShowSeasons() {
        assertEquals(
            listOf(1, 2, 3),
            seasonNumbersFromShow(
                listOf(
                    SeasonSummaryDto(1, 8),
                    SeasonSummaryDto(2, 8),
                    SeasonSummaryDto(3, 12),
                ),
                emptyList(),
            ),
        )
        assertEquals(
            listOf(1, 2),
            seasonNumbersFromShow(emptyList(), sampleEpisodes),
        )
    }

    @Test
    fun episodeStartPositionMs_respectsFromStartAndWatched() {
        assertEquals(0L, episodeStartPositionMs(sampleEpisodes[2], fromStart = true))
        assertEquals(90_000L, episodeStartPositionMs(sampleEpisodes[2], fromStart = false))
        assertEquals(0L, episodeStartPositionMs(sampleEpisodes[1], fromStart = false))
    }
}
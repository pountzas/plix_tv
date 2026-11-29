package tv.plix.ui

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue
import tv.plix.api.EpisodeDto

class PlayerNextEpisodeTest {
    @Test
    fun formatNextEpisodeButtonLabel_includesEpisodeCodeAndTitle() {
        val episode =
            EpisodeDto(
                id = "ep-1",
                seasonNumber = 1,
                episodeNumber = 5,
                title = "Pop",
            )
        assertEquals("Next: E5 'Pop'", formatNextEpisodeButtonLabel(episode))
    }

    @Test
    fun formatNextEpisodeButtonLabel_omitsQuotesWhenTitleMissing() {
        val episode =
            EpisodeDto(
                id = "ep-1",
                seasonNumber = 1,
                episodeNumber = 5,
                title = null,
            )
        assertEquals("Next: E5", formatNextEpisodeButtonLabel(episode))
    }

    @Test
    fun shouldShowNextEpisodeButton_onlyWhenSuccessorExists() {
        val episode =
            EpisodeDto(id = "ep-2", seasonNumber = 1, episodeNumber = 6, title = "Next")
        assertTrue(shouldShowNextEpisodeButton(episode))
        assertFalse(shouldShowNextEpisodeButton(null))
    }

    @Test
    fun nextEpisodeMediaRequest_usesEpisodeIdAndKind() {
        val episode = EpisodeDto(id = "ep-next", seasonNumber = 2, episodeNumber = 1, title = "Pilot")
        assertEquals("ep-next" to "episode", nextEpisodeMediaRequest(episode))
    }
}
package tv.plix.ui

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import tv.plix.api.ContinueWatchingItemDto

class ContinueWatchingCopyTest {
    @Test
    fun continueWatchingCardTitle_formatsEpisodeWithShow() {
        val item =
            ContinueWatchingItemDto(
                mediaId = "ep-1",
                mediaKind = "episode",
                title = "Honeydew",
                showTitle = "The Bear",
                seasonNumber = 2,
                episodeNumber = 4,
                positionMs = 680_000,
                durationMs = 1_360_000,
                posterUrl = null,
            )

        assertEquals("The Bear · S2 E4", continueWatchingCardTitle(item))
    }

    @Test
    fun continueWatchingCardSubtitle_episodeShowsTitleAndTimeLeft() {
        val item =
            ContinueWatchingItemDto(
                mediaId = "ep-1",
                mediaKind = "episode",
                title = "Honeydew",
                showTitle = "The Bear",
                seasonNumber = 2,
                episodeNumber = 4,
                positionMs = 680_000,
                durationMs = 1_360_000,
                posterUrl = null,
            )

        assertEquals(
            " · 'Honeydew' · 11:20 left",
            continueWatchingCardSubtitle(item, emptyMap()),
        )
    }

    @Test
    fun continueWatchingCardSubtitle_movieShowsYearAndResumeClock() {
        val item =
            ContinueWatchingItemDto(
                mediaId = "m-heat",
                mediaKind = "movie",
                title = "Heat",
                positionMs = 6_312_000,
                durationMs = null,
                posterUrl = null,
            )

        assertEquals(
            " · 1995 · resume 1:45:12",
            continueWatchingCardSubtitle(item, mapOf("m-heat" to 1995)),
        )
    }

    @Test
    fun progressFraction_clampsAndReturnsNullWithoutDuration() {
        assertNull(progressFraction(100, null))
        assertEquals(0.25f, progressFraction(900_000, 3_600_000)!!, 0.001f)
        assertEquals(1f, progressFraction(5_000, 1_000))
        assertEquals(0f, progressFraction(-1, 100))
    }

    @Test
    fun formatPlaybackClock_formatsHoursMinutesSeconds() {
        assertEquals("11:20", formatPlaybackClock(680_000))
        assertEquals("1:45:12", formatPlaybackClock(6_312_000))
    }

    @Test
    fun showsSeasonLabel_pluralizesSeasonCount() {
        assertEquals("", showsSeasonLabel(0))
        assertEquals("1 season", showsSeasonLabel(1))
        assertEquals("3 seasons", showsSeasonLabel(3))
    }

    @Test
    fun continueWatchingCardSubtitle_openedEpisodeOmitsTimeLeft() {
        val item =
            ContinueWatchingItemDto(
                mediaId = "gftv-1",
                mediaKind = "episode",
                title = "Episode title",
                showTitle = "Show",
                seasonNumber = 1,
                episodeNumber = 2,
                positionMs = 0L,
                durationMs = 3_600_000,
                posterUrl = null,
                progressMode = "opened",
            )

        assertEquals(" · 'Episode title'", continueWatchingCardSubtitle(item, emptyMap()))
    }

    @Test
    fun continueWatchingProgressFraction_openedReturnsNullEvenWithDuration() {
        val item =
            ContinueWatchingItemDto(
                mediaId = "gftv-1",
                mediaKind = "episode",
                title = "Episode",
                positionMs = 0L,
                durationMs = 3_600_000,
                posterUrl = null,
                progressMode = "opened",
            )

        assertNull(continueWatchingProgressFraction(item))
    }
}
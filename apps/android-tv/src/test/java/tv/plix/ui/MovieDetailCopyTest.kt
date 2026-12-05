package tv.plix.ui

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue
import tv.plix.api.AudioTrackDto
import tv.plix.api.VideoSummaryDto

class MovieDetailCopyTest {
    @Test
    fun formatDurationShort_formatsHoursAndMinutes() {
        assertEquals("2h 50m", formatDurationShort(10_200_000))
        assertEquals("1h", formatDurationShort(3_600_000))
        assertEquals("2m", formatDurationShort(90_000))
        assertEquals(null, formatDurationShort(null))
    }

    @Test
    fun formatMovieHeaderMeta_joinsYearAndRuntime() {
        assertEquals("1995 · 2h 50m", formatMovieHeaderMeta(1995, 10_200_000))
        assertEquals("2h 50m", formatMovieHeaderMeta(null, 10_200_000))
    }

    @Test
    fun formatMovieDetailChips_omitsEmptyValues() {
        val video = VideoSummaryDto(codec = "h264", width = 1920, height = 1080)
        val audio = AudioTrackDto(index = 1, codec = "ac3", language = "eng", channels = 6)
        assertEquals(
            listOf("1080p", "H.264", "AC3 5.1"),
            formatMovieDetailChips(video, audio),
        )
    }

    @Test
    fun movieResumeButtonLabel_includesFormattedPosition() {
        assertEquals("Resume from 1:45:12", movieResumeButtonLabel(6_312_000))
    }

    @Test
    fun shouldShowMovieResume_whenProgressPositive() {
        assertTrue(shouldShowMovieResume(6_312_000))
        assertFalse(shouldShowMovieResume(0))
        assertFalse(shouldShowMovieResume(null))
    }
}
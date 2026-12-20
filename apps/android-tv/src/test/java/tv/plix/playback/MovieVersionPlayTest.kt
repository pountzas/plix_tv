package tv.plix.playback

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue
import tv.plix.api.MediaVersionDto
import tv.plix.api.MovieDetailDto
import tv.plix.capabilities.ReportedCapabilities
import tv.plix.ui.movieStartPositionMs

class MovieVersionPlayTest {
    private val hd =
        MediaVersionDto(id = "file-1080", label = "1080p", height = 1080, fileName = "1080.mkv")
    private val uhd =
        MediaVersionDto(id = "file-2160", label = "2160p", height = 2160, fileName = "2160.mkv")

  private val hevcCaps =
      ReportedCapabilities(video = listOf("h264", "hevc"), audio = listOf("aac"), containers = listOf("mkv"))

    private val h264OnlyCaps =
        ReportedCapabilities(video = listOf("h264"), audio = listOf("aac"), containers = listOf("mkv"))

    @Test
    fun shouldShowMovieVersionPicker_false_forSingleVersion() {
        assertFalse(shouldShowMovieVersionPicker(listOf(hd)))
    }

    @Test
    fun shouldShowMovieVersionPicker_true_forMultipleVersions() {
        assertTrue(shouldShowMovieVersionPicker(listOf(hd, uhd)))
    }

    @Test
    fun pickDefaultMovieVersionId_prefersHighestDirectPlayHeightWithHevc() {
        assertEquals(
            "file-2160",
            pickDefaultMovieVersionId(listOf(hd, uhd), hevcCaps),
        )
    }

    @Test
    fun pickDefaultMovieVersionId_withoutHevc_capsAt1080p() {
        assertEquals(
            "file-1080",
            pickDefaultMovieVersionId(listOf(hd, uhd), h264OnlyCaps),
        )
    }

    @Test
    fun moviePlaybackMediaId_singleVersion_usesFileId() {
        assertEquals(
            "file-1080",
            moviePlaybackMediaId(
                catalogId = "movie-1",
                versions = listOf(hd),
                selectedVersionId = null,
                caps = h264OnlyCaps,
            ),
        )
    }

    @Test
    fun moviePlaybackMediaId_multipleVersions_usesSelectedFileId() {
        assertEquals(
            "file-1080",
            moviePlaybackMediaId(
                catalogId = "movie-1",
                versions = listOf(hd, uhd),
                selectedVersionId = "file-1080",
                caps = hevcCaps,
            ),
        )
    }

    @Test
    fun moviePlaybackMediaId_emptyVersions_fallsBackToCatalogId() {
        assertEquals(
            "movie-1",
            moviePlaybackMediaId(
                catalogId = "movie-1",
                versions = emptyList(),
                selectedVersionId = null,
                caps = h264OnlyCaps,
            ),
        )
    }

    @Test
    fun movieStartPositionMs_resume_usesTitleProgressWithAnyVersion() {
        val detail =
            MovieDetailDto(
                id = "movie-1",
                title = "Title",
                libraryId = "lib",
                fileName = "movie.mkv",
                progressMs = 120_000L,
            )
        assertEquals(120_000L, movieStartPositionMs(detail, fromStart = false))
    }

    @Test
    fun formatMovieVersionRowLabel_marksDefault() {
        assertEquals("2160p · Default", formatMovieVersionRowLabel(uhd, isDefault = true))
        assertEquals("1080p", formatMovieVersionRowLabel(hd, isDefault = false))
    }

    @Test
    fun formatMovieVersionRowLabel_includesHeightWhenEditionSetsLabel() {
        val extended =
            MediaVersionDto(
                id = "file-ext",
                label = "Extended",
                height = 2160,
                edition = "Extended",
                fileName = "Movie.2160p.mkv",
            )

        assertEquals("2160p · Extended", formatMovieVersionRowLabel(extended, isDefault = false))
        assertEquals("2160p · Extended · Default", formatMovieVersionRowLabel(extended, isDefault = true))
    }

    @Test
    fun moviePlaybackMediaId_staleSelectedId_fallsBackToDefault() {
        assertEquals(
            "file-2160",
            moviePlaybackMediaId(
                catalogId = "movie-1",
                versions = listOf(hd, uhd),
                selectedVersionId = "file-removed",
                caps = hevcCaps,
            ),
        )
    }
}
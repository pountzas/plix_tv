package tv.plix.greekfree

import kotlin.test.Test
import kotlin.test.assertEquals
import tv.plix.api.ContinueWatchingItemDto

class GreekFreeTvContinueWatchingTest {
    @Test
    fun splitsOfficialPageItemsFromLocalContinueWatching() {
        val items =
            listOf(
                ContinueWatchingItemDto(
                    mediaId = "m1",
                    mediaKind = "movie",
                    title = "Local",
                    positionMs = 1,
                ),
                ContinueWatchingItemDto(
                    mediaId = "gftv-1",
                    mediaKind = "movie",
                    title = "Mega drama",
                    progressMode = "opened",
                ),
            )
        val split =
            splitContinueWatching(
                items,
                greekTitleIds = setOf("gftv-1"),
                greekLibraryVisible = true,
            )
        assertEquals(1, split.local.size)
        assertEquals("m1", split.local.single().mediaId)
        assertEquals(1, split.greekOfficial.size)
        assertEquals("gftv-1", split.greekOfficial.single().mediaId)
    }

    @Test
    fun openedProgressMode_classifiedAsOfficialEvenWithoutCatalogIds() {
        val items =
            listOf(
                ContinueWatchingItemDto(
                    mediaId = "gftv-missing",
                    mediaKind = "movie",
                    title = "Mega",
                    progressMode = "opened",
                ),
            )
        val split =
            splitContinueWatching(
                items,
                greekTitleIds = emptySet(),
                greekLibraryVisible = true,
            )
        assertEquals(0, split.local.size)
        assertEquals(1, split.greekOfficial.size)
    }

    @Test
    fun officialItems_hiddenFromLocalWhenGreekLibraryNotVisible() {
        val items =
            listOf(
                ContinueWatchingItemDto(
                    mediaId = "gftv-1",
                    mediaKind = "movie",
                    title = "Mega",
                    progressMode = "opened",
                ),
            )
        val split =
            splitContinueWatching(
                items,
                greekTitleIds = emptySet(),
                greekLibraryVisible = false,
            )
        assertEquals(0, split.local.size)
        assertEquals(0, split.greekOfficial.size)
    }
}
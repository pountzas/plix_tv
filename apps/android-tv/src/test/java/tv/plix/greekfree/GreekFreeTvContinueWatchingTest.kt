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
        val split = splitContinueWatching(items, greekTitleIds = setOf("gftv-1"))
        assertEquals(1, split.local.size)
        assertEquals("m1", split.local.single().mediaId)
        assertEquals(1, split.greekOfficial.size)
        assertEquals("gftv-1", split.greekOfficial.single().mediaId)
    }
}
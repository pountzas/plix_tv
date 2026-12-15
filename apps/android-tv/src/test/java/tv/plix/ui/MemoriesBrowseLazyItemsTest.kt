package tv.plix.ui

import kotlin.test.Test
import kotlin.test.assertEquals
import tv.plix.api.MemoryItemDto
import tv.plix.api.MemoryMediaKind

class MemoriesBrowseLazyItemsTest {
    @Test
    fun buildMemoriesBrowseLazyItems_emitsHeaderAndEachRowSeparately() {
        val items =
            (1..13).map { n ->
                MemoryItemDto(
                    id = "memory:lib:photo$n.jpg",
                    libraryId = "lib",
                    path = "/p/photo$n.jpg",
                    mediaKind = MemoryMediaKind.Photo,
                    takenAt = "2025-06-01T12:00:00Z",
                )
            }
        val sections = groupMemoryItemsByMonth(items)

        val lazy = buildMemoriesBrowseLazyItems(sections, columns = 6)

        assertEquals(
            listOf(
                MemoriesBrowseLazyItem.MonthHeader("June 2025", "2025-06"),
                MemoriesBrowseLazyItem.TileRow("2025-06", 0, items.take(6)),
                MemoriesBrowseLazyItem.TileRow("2025-06", 1, items.drop(6).take(6)),
                MemoriesBrowseLazyItem.TileRow("2025-06", 2, items.drop(12)),
            ),
            lazy,
        )
    }
}
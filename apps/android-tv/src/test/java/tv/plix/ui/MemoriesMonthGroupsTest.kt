package tv.plix.ui

import kotlin.test.Test
import kotlin.test.assertEquals
import tv.plix.api.MemoryItemDto
import tv.plix.api.MemoryMediaKind

class MemoriesMonthGroupsTest {
    @Test
    fun groupMemoryItemsByMonth_groupsByYearMonthNewestSectionFirst() {
        val items =
            listOf(
                MemoryItemDto(
                    id = "memory:lib:older.jpg",
                    libraryId = "lib",
                    path = "/photos/older.jpg",
                    mediaKind = MemoryMediaKind.Photo,
                    takenAt = "2024-06-15T10:00:00Z",
                ),
                MemoryItemDto(
                    id = "memory:lib:newer.mp4",
                    libraryId = "lib",
                    path = "/photos/newer.mp4",
                    mediaKind = MemoryMediaKind.Video,
                    takenAt = "2025-01-02T12:00:00Z",
                ),
                MemoryItemDto(
                    id = "memory:lib:same-month.jpg",
                    libraryId = "lib",
                    path = "/photos/same-month.jpg",
                    mediaKind = MemoryMediaKind.Photo,
                    takenAt = "2025-01-20T08:30:00Z",
                ),
            )

        val sections = groupMemoryItemsByMonth(items)

        assertEquals(2, sections.size)
        assertEquals("January 2025", sections[0].label)
        assertEquals(listOf("memory:lib:newer.mp4", "memory:lib:same-month.jpg"), sections[0].items.map { it.id })
        assertEquals("June 2024", sections[1].label)
        assertEquals(listOf("memory:lib:older.jpg"), sections[1].items.map { it.id })
    }

    @Test
    fun groupMemoryItemsByMonth_putsItemsWithoutTakenAtInUnknownSectionLast() {
        val items =
            listOf(
                MemoryItemDto(
                    id = "memory:lib:dated.jpg",
                    libraryId = "lib",
                    path = "/photos/dated.jpg",
                    mediaKind = MemoryMediaKind.Photo,
                    takenAt = "2025-03-01T00:00:00Z",
                ),
                MemoryItemDto(
                    id = "memory:lib:unknown.jpg",
                    libraryId = "lib",
                    path = "/photos/unknown.jpg",
                    mediaKind = MemoryMediaKind.Photo,
                    takenAt = null,
                ),
            )

        val sections = groupMemoryItemsByMonth(items)

        assertEquals(2, sections.size)
        assertEquals("March 2025", sections[0].label)
        assertEquals("Unknown date", sections[1].label)
        assertEquals("memory:lib:unknown.jpg", sections[1].items.single().id)
    }
}
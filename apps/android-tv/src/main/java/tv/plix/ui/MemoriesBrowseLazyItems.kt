package tv.plix.ui

import tv.plix.api.MemoryItemDto

sealed class MemoriesBrowseLazyItem {
    abstract val lazyKey: String

    data class MonthHeader(
        val label: String,
        val sectionKey: String,
    ) : MemoriesBrowseLazyItem() {
        override val lazyKey: String = "header:$sectionKey"
    }

    data class TileRow(
        val sectionKey: String,
        val rowIndex: Int,
        val items: List<MemoryItemDto>,
    ) : MemoriesBrowseLazyItem() {
        override val lazyKey: String = "row:$sectionKey:$rowIndex"
    }
}

fun buildMemoriesBrowseLazyItems(
    sections: List<MemoryMonthSection>,
    columns: Int,
): List<MemoriesBrowseLazyItem> {
    val out = mutableListOf<MemoriesBrowseLazyItem>()
    for (section in sections) {
        val sectionKey = section.sortKey ?: section.label
        out += MemoriesBrowseLazyItem.MonthHeader(section.label, sectionKey)
        section.items.chunked(columns).forEachIndexed { rowIndex, row ->
            out += MemoriesBrowseLazyItem.TileRow(sectionKey, rowIndex, row)
        }
    }
    return out
}
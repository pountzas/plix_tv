package tv.plix.ui

import kotlin.test.Test
import kotlin.test.assertEquals

class MemoryStreamPathTest {
    @Test
    fun streamUrlPath_percentEncodesMemoryIds() {
        val path = streamUrlPath("memory:lib-1:/holiday #1.jpg")
        assertEquals("/stream/memory%3Alib-1%3A%2Fholiday%20%231.jpg", path)
    }
}
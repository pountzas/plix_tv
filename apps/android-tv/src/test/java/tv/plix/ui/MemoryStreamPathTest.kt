package tv.plix.ui

import kotlin.test.Test
import kotlin.test.assertEquals

class MemoryStreamPathTest {
    @Test
    fun streamUrlPath_percentEncodesMemoryIds() {
        val path = streamUrlPath("memory:lib-1:/holiday #1.jpg")
        assertEquals("/stream/memory%3Alib-1%3A%2Fholiday%20%231.jpg", path)
    }

    @Test
    fun memoryThumbnailPath_usesThumbnailsEndpointWithSize() {
        assertEquals(
            "/thumbnails/memory%3Alib-1%3A%2Fholiday%20%231.jpg?size=256",
            memoryThumbnailPath("memory:lib-1:/holiday #1.jpg"),
        )
    }

    @Test
    fun memoryThumbnailPath_percentEncodesNonAsciiIds() {
        assertEquals(
            "/thumbnails/memory%3Alib%3Acaf%C3%A9.jpg?size=256",
            memoryThumbnailPath("memory:lib:café.jpg"),
        )
    }

    @Test
    fun encodePathSegment_utf8NonAsciiUsesTwoBytePercentEncoding() {
        assertEquals("%C3%A9", encodePathSegment("é"))
        assertEquals(
            "/stream/memory%3Alib%3Acaf%C3%A9.jpg",
            streamUrlPath("memory:lib:café.jpg"),
        )
    }
}
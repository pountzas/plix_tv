package tv.plix.ui

import kotlin.test.Test
import kotlin.test.assertNull
import tv.plix.api.MemoryItemDto
import tv.plix.api.MemoryMediaKind

class MemoryThumbnailRequestTest {
    @Test
    fun memoryThumbnailRequest_returnsNullForVideoItems() {
        val video =
            MemoryItemDto(
                id = "memory:lib:clip.mp4",
                libraryId = "lib",
                path = "/trips/clip.mp4",
                mediaKind = MemoryMediaKind.Video,
            )

        assertNull(memoryThumbnailRequest(video, baseUrl = "http://10.0.0.8:32400", token = "tok"))
    }
}
package tv.plix.api

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlinx.serialization.json.Json

class GreekFreeTvDtoTest {
    private val json = Json { ignoreUnknownKeys = true }

    @Test
    fun decodeChannelRow() {
        val row =
            json.decodeFromString<GreekFreeTvChannelDto>(
                """
                {
                  "id": "gftv-1",
                  "libraryId": "lib",
                  "channelId": "mega",
                  "title": "Drama",
                  "officialPageUrl": "https://www.megatv.com/watch/x",
                  "watched": false
                }
                """.trimIndent(),
            )
        assertEquals("mega", row.channelId)
    }

    @Test
    fun decodeContinueWatchingOpened_omitsPositionMs() {
        val item =
            json.decodeFromString<ContinueWatchingItemDto>(
                """
                {
                  "mediaId": "gftv-1",
                  "mediaKind": "movie",
                  "title": "Drama",
                  "progressMode": "opened",
                  "posterUrl": null
                }
                """.trimIndent(),
            )
        assertEquals("opened", item.progressMode)
        assertEquals(null, item.positionMs)
    }
}
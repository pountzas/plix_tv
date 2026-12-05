package tv.plix.discovery

import kotlin.test.Test
import kotlin.test.assertEquals

class BrowsePlixTest {
    @Test
    fun browsePlix_mapsMatchingPlixRecordsToHttpsUrls() {
        val records =
            """
            Plix|192.168.1.2|9000|_other._tcp
            Plix (2)|192.168.1.10|8080|_plix._tcp
            Plix|192.168.1.11|8081|_plix._tcp.
            Printer|192.168.1.12|8082|_plix._tcp
            """.trimIndent()

        assertEquals(
            listOf("https://192.168.1.10:8080", "https://192.168.1.11:8081"),
            browsePlix(records),
        )
    }

    @Test
    fun browsePlix_emptyRecords_returnsEmpty() {
        assertEquals(emptyList(), browsePlix(""))
    }
}

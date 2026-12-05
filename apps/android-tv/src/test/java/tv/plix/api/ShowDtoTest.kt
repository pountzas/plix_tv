package tv.plix.api

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class ShowDtoTest {
    @Test
    fun decodeShowList_mapsShowsJson() {
        val shows =
            decodeShowList(
                """[{"id":"show-bear","title":"The Bear","libraryId":"lib-tv","posterUrl":"/images/show-bear"}]""",
            )

        assertEquals(1, shows.size)
        assertEquals("show-bear", shows[0].id)
        assertEquals("The Bear", shows[0].title)
        assertEquals("lib-tv", shows[0].libraryId)
        assertEquals("/images/show-bear", shows[0].posterUrl)
    }

    @Test
    fun decodeShowList_mapsSeasonCountsWhenPresent() {
        val shows =
            decodeShowList(
                """[{"id":"show-bear","title":"The Bear","libraryId":"lib-tv","seasonCount":3,"episodeCount":28}]""",
            )

        assertEquals(3, shows.single().seasonCount)
        assertEquals(28, shows.single().episodeCount)
    }

    @Test
    fun decodeShowList_mapsSeasonCountsWhenPresent() {
        val shows =
            decodeShowList(
                """[{"id":"show-bear","title":"The Bear","libraryId":"lib-tv","seasonCount":3,"episodeCount":28}]""",
            )

        assertEquals(3, shows.single().seasonCount)
        assertEquals(28, shows.single().episodeCount)
    }

    @Test
    fun decodeShowList_posterUrlNullWhenAbsent() {
        val shows =
            decodeShowList(
                """[{"id":"show-bear","title":"The Bear","libraryId":"lib-tv"}]""",
            )

        assertNull(shows.single().posterUrl)
    }

    @Test
    fun decodeEpisodeList_mapsSeasonEpisodeAndTitle() {
        val episodes =
            decodeEpisodeList(
                """[{"id":"ep-bear","seasonNumber":2,"episodeNumber":4,"title":null}]""",
            )

        assertEquals("ep-bear", episodes.single().id)
        assertEquals(2, episodes.single().seasonNumber)
        assertEquals(4, episodes.single().episodeNumber)
        assertNull(episodes.single().title)
    }
}

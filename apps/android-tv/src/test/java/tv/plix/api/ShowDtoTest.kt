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

    @Test
    fun decodeEpisodeList_mapsProgressFields() {
        val episodes =
            decodeEpisodeList(
                """[{"id":"ep-bear","seasonNumber":2,"episodeNumber":4,"title":null,"progressMs":90000,"watched":false,"durationMs":3600000}]""",
            )

        assertEquals(90_000, episodes.single().progressMs)
        assertEquals(false, episodes.single().watched)
        assertEquals(3_600_000, episodes.single().durationMs)
    }

    @Test
    fun decodeShowDetail_mapsSeasonsAndResumeEpisode() {
        val detail =
            decodeShowDetail(
                """{"id":"show-bear","title":"The Bear","libraryId":"lib-tv","seasonCount":3,"episodeCount":28,"seasons":[{"seasonNumber":1,"episodeCount":8},{"seasonNumber":2,"episodeCount":8}],"resumeEpisodeId":"ep-s2e4"}""",
            )

        assertEquals(3, detail.seasonCount)
        assertEquals(2, detail.seasons.size)
        assertEquals("ep-s2e4", detail.resumeEpisodeId)
    }
}

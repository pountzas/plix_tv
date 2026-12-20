package tv.plix.api

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class MovieDtoTest {
    @Test
    fun decodeMovieDto_mapsSlice1JsonFields() {
        val movie =
            decodeMovieDto("""{"id":"m1","title":"Heat","year":1995,"libraryId":"l1"}""")

        assertEquals("Heat", movie.title)
        assertEquals(1995, movie.year)
    }

    @Test
    fun decodeMovieList_mapsSlice1JsonArray() {
        val movies =
            decodeMovieList(
                """[{"id":"m1","title":"Heat","year":1995,"libraryId":"l1"}]""",
            )

        assertEquals(1, movies.size)
        assertEquals("m1", movies[0].id)
        assertEquals("Heat", movies[0].title)
        assertEquals(1995, movies[0].year)
        assertEquals("l1", movies[0].libraryId)
    }

    @Test
    fun decodeMovieDto_readsPosterUrl() {
        val movie =
            decodeMovieDto(
                """{"id":"m1","title":"Heat","year":1995,"libraryId":"l1","posterUrl":"/images/m1"}""",
            )

        assertEquals("/images/m1", movie.posterUrl)
    }

    @Test
    fun decodeMovieDto_posterUrlNullWhenAbsent() {
        val movie =
            decodeMovieDto("""{"id":"m1","title":"Heat","year":1995,"libraryId":"l1"}""")

        assertNull(movie.posterUrl)
    }

    @Test
    fun decodeMovieDetail_mapsPlaybackMetadata() {
        val movie =
            decodeMovieDetail(
                """
                {
                  "id": "m-heat",
                  "title": "Heat",
                  "year": 1995,
                  "libraryId": "lib-movies",
                  "fileName": "Heat (1995).mkv",
                  "durationMs": 10200000,
                  "video": { "codec": "h264", "width": 1920, "height": 1080 },
                  "audioTracks": [{ "index": 1, "codec": "ac3", "language": "eng", "channels": 6 }],
                  "subtitleTracks": [{ "index": 2, "language": "ell", "codec": "subrip" }],
                  "progressMs": 6312000,
                  "watched": false
                }
                """.trimIndent(),
            )

        assertEquals("Heat (1995).mkv", movie.fileName)
        assertEquals(6_312_000, movie.progressMs)
        assertEquals(1080, movie.video?.height)
        assertEquals(1, movie.audioTracks.single().index)
    }

    @Test
    fun decodeMediaVersionList_mapsEditionAndHeight() {
        val versions =
            decodeMediaVersionList(
                """
                [
                  {
                    "id": "file-1",
                    "label": "2160p",
                    "height": 2160,
                    "edition": "Extended",
                    "fileName": "Movie.2160p.mkv"
                  }
                ]
                """.trimIndent(),
            )

        assertEquals("Extended", versions.single().edition)
        assertEquals(2160, versions.single().height)
    }
}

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
    fun posterLabel_isPosterUrlOrNull() {
        val withPoster =
            decodeMovieDto(
                """{"id":"m1","title":"Heat","year":1995,"libraryId":"l1","posterUrl":"/images/m1"}""",
            )
        val withoutPoster =
            decodeMovieDto("""{"id":"m1","title":"Heat","year":1995,"libraryId":"l1"}""")

        assertEquals("/images/m1", posterLabel(withPoster))
        assertNull(posterLabel(withoutPoster))
    }
}

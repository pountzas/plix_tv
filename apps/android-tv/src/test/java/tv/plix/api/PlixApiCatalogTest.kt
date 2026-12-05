package tv.plix.api

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlinx.coroutines.test.runTest
import tv.plix.pairing.FakePlixApi

class PlixApiCatalogTest {
    @Test
    fun listMovies_returnsDecodedCatalog() = runTest {
        val movies =
            decodeMovieList(
                """[{"id":"m1","title":"Heat","year":1995,"libraryId":"l1"}]""",
            )
        val api =
            FakePlixApi(
                PairingComplete(deviceId = "dev1", token = "tok", certSha256 = "a".repeat(64)),
                movies = movies,
            )

        val listed = api.listMovies()

        assertEquals("Heat", listed.single().title)
        assertEquals(1995, listed.single().year)
        assertEquals("m1", listed.single().id)
        assertEquals("l1", listed.single().libraryId)
    }
}

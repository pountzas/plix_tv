package tv.plix.ui

import tv.plix.api.MovieDto

/**
 * Compose for TV home browse (stub until `:android-tv` is an Android app/library).
 *
 * Intended Compose layout (androidx.tv.material3 + foundation LazyRow):
 * ```
 * @Composable
 * fun HomeScreen(movies: List<MovieDto>, onPlay: (MovieDto) -> Unit) {
 *   LazyColumn {
 *     item {
 *       Text("Movies")
 *       LazyRow {
 *         items(movies) { movie ->
 *           StandardCardContainer(
 *             imageCard = { /* poster */ },
 *             title = { Text(movie.title) },
 *             subtitle = { movie.year?.let { Text(it.toString()) } },
 *             modifier = Modifier.clickable { onPlay(movie) },
 *           )
 *         }
 *       }
 *     }
 *   }
 * }
 * ```
 * Docs: https://developer.android.com/training/tv/playback/compose
 * Deps (when AGP): `androidx.tv:tv-material`, `androidx.compose.foundation`
 *
 * Pairing already uses `deviceKind = "tv"` in [tv.plix.pairing.PairingRepository].
 */
class HomeScreen(
    private val onPlay: (MovieDto) -> Unit,
) {
    fun rows(movies: List<MovieDto>): List<HomeRow> =
        if (movies.isEmpty()) emptyList()
        else listOf(HomeRow(title = "Movies", movies = movies))

    fun select(movie: MovieDto) {
        onPlay(movie)
    }
}

data class HomeRow(
    val title: String,
    val movies: List<MovieDto>,
)

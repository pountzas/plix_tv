package tv.plix.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.tv.material3.MaterialTheme
import androidx.tv.material3.StandardCardContainer
import androidx.tv.material3.Text
import tv.plix.api.MovieDto

/**
 * Compose for TV home browse — Movies row with [LazyRow] + [StandardCardContainer].
 *
 * Docs: https://developer.android.com/training/tv/playback/compose
 * Pairing uses `deviceKind = "tv"` in [tv.plix.pairing.PairingRepository].
 */
@Composable
fun HomeScreen(
    movies: List<MovieDto>,
    onPlay: (MovieDto) -> Unit,
    modifier: Modifier = Modifier,
) {
    MaterialTheme {
        LazyColumn(
            modifier = modifier.fillMaxSize(),
            contentPadding = PaddingValues(24.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            if (movies.isNotEmpty()) {
                item {
                    MoviesRow(title = "Movies", movies = movies, onPlay = onPlay)
                }
            }
        }
    }
}

@Composable
private fun MoviesRow(
    title: String,
    movies: List<MovieDto>,
    onPlay: (MovieDto) -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(text = title, style = MaterialTheme.typography.headlineSmall)
        LazyRow(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            items(movies, key = { it.id }) { movie ->
                StandardCardContainer(
                    modifier = Modifier.clickable { onPlay(movie) },
                    imageCard = {
                        Box(
                            modifier =
                                Modifier
                                    .width(140.dp)
                                    .height(210.dp)
                                    .background(Color.DarkGray),
                        )
                    },
                    title = { Text(movie.title) },
                    subtitle = {
                        movie.year?.let { year -> Text(year.toString()) }
                    },
                )
            }
        }
    }
}

package tv.plix.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.tv.material3.Card
import androidx.tv.material3.MaterialTheme
import androidx.tv.material3.StandardCardContainer
import androidx.tv.material3.Text
import tv.plix.api.MovieDto
import tv.plix.api.posterLabel

/**
 * Compose for TV home browse — Movies row with [LazyRow] + [StandardCardContainer].
 *
 * D-pad: [Card] `onClick` (TV Material) — not [androidx.compose.foundation.clickable].
 * Docs: https://developer.android.com/training/tv/playback/compose
 */
@Composable
fun HomeScreen(
    movies: List<MovieDto>,
    onPlay: (MovieDto) -> Unit,
    modifier: Modifier = Modifier,
) {
    val firstFocus = remember { FocusRequester() }
    LaunchedEffect(movies) {
        if (movies.isNotEmpty()) {
            firstFocus.requestFocus()
        }
    }

    MaterialTheme {
        LazyColumn(
            modifier = modifier.fillMaxSize(),
            contentPadding = PaddingValues(24.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            if (movies.isNotEmpty()) {
                item {
                    MoviesRow(
                        title = "Movies",
                        movies = movies,
                        onPlay = onPlay,
                        firstFocus = firstFocus,
                    )
                }
            } else {
                item {
                    Text(
                        text = "No movies in library",
                        style = MaterialTheme.typography.headlineSmall,
                    )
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
    firstFocus: FocusRequester,
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(text = title, style = MaterialTheme.typography.headlineSmall)
        LazyRow(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            items(movies, key = { it.id }) { movie ->
                val isFirst = movie.id == movies.first().id
                StandardCardContainer(
                    imageCard = { interactionSource ->
                        Card(
                            onClick = { onPlay(movie) },
                            modifier =
                                Modifier
                                    .width(140.dp)
                                    .height(210.dp)
                                    .then(if (isFirst) Modifier.focusRequester(firstFocus) else Modifier),
                            interactionSource = interactionSource,
                        ) {
                            Box(
                                modifier =
                                    Modifier
                                        .width(140.dp)
                                        .height(210.dp)
                                        .background(Color.DarkGray),
                            )
                        }
                    },
                    title = { Text(movie.title) },
                    subtitle = {
                        Column {
                            movie.year?.let { year -> Text(year.toString()) }
                            posterLabel(movie)?.let { poster -> Text(poster) }
                        }
                    },
                )
            }
        }
    }
}

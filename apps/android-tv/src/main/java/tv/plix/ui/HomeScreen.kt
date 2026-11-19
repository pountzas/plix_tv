package tv.plix.ui

import android.graphics.BitmapFactory
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues

import androidx.tv.material3.CardDefaults
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import androidx.tv.material3.Card
import androidx.tv.material3.MaterialTheme
import androidx.tv.material3.StandardCardContainer
import androidx.tv.material3.Text
import tv.plix.api.MovieDto
import tv.plix.api.ShowDto
import tv.plix.ui.theme.PlixDesignTokens
import tv.plix.ui.theme.PlixSafeInsets
import tv.plix.ui.theme.plixCardBorder
import tv.plix.ui.theme.plixCardGlow
import tv.plix.ui.theme.plixCardScale
import tv.plix.ui.theme.plixCardShape

/**
 * Compose for TV home browse — Movies row with [LazyRow] + [StandardCardContainer].
 *
 * D-pad: [Card] `onClick` (TV Material) — not [androidx.compose.foundation.clickable].
 * Docs: https://developer.android.com/training/tv/playback/compose
 */
@Composable
fun HomeScreen(
    movies: List<MovieDto>,
    shows: List<ShowDto>,
    baseUrl: String,
    token: String,
    certSha256: String?,
    onPlay: (MovieDto) -> Unit,
    onOpenShow: (ShowDto) -> Unit,
    modifier: Modifier = Modifier,
) {
    val firstFocus = remember { FocusRequester() }
    LaunchedEffect(movies, shows) {
        if (movies.isNotEmpty() || shows.isNotEmpty()) {
            firstFocus.requestFocus()
        }
    }

    LazyColumn(
        modifier = modifier.fillMaxSize(),
        verticalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceLg.dp),
    ) {
            if (movies.isEmpty() && shows.isEmpty()) {
                item {
                    Text(
                        text = "No movies or shows in library",
                        style = MaterialTheme.typography.headlineSmall,
                    )
                }
            }
            if (movies.isNotEmpty()) {
                item {
                    MoviesRow(
                        title = "Movies",
                        movies = movies,
                        baseUrl = baseUrl,
                        token = token,
                        certSha256 = certSha256,
                        onPlay = onPlay,
                        firstFocus = firstFocus,
                    )
                }
            }
            if (shows.isNotEmpty()) {
                item {
                    ShowsRow(
                        shows = shows,
                        baseUrl = baseUrl,
                        token = token,
                        certSha256 = certSha256,
                        onOpenShow = onOpenShow,
                        firstFocus = if (movies.isEmpty()) firstFocus else null,
                    )
                }
            }
        }
}

@Composable
private fun MoviesRow(
    title: String,
    movies: List<MovieDto>,
    baseUrl: String,
    token: String,
    certSha256: String?,
    onPlay: (MovieDto) -> Unit,
    firstFocus: FocusRequester,
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(text = title, style = MaterialTheme.typography.headlineSmall)
        LazyRow(
            horizontalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceMd.dp),
            contentPadding =
                PaddingValues(
                    horizontal = PlixSafeInsets.lazyRowHorizontalContentPaddingDp.dp,
                ),
        ) {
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
                            scale = plixCardScale(),
                            shape = plixCardShape(),
                            border = plixCardBorder(),
                            glow = plixCardGlow(),
                            colors =
                                CardDefaults.colors(
                                    containerColor = MaterialTheme.colorScheme.surface,
                                ),
                        ) {
                            MoviePoster(
                                request = moviePosterRequest(movie.posterUrl, baseUrl, token),
                                certSha256 = certSha256,
                                contentDescription = movie.title,
                                modifier =
                                    Modifier
                                        .width(140.dp)
                                        .height(210.dp),
                            )
                        }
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

@Composable
private fun ShowsRow(
    shows: List<ShowDto>,
    baseUrl: String,
    token: String,
    certSha256: String?,
    onOpenShow: (ShowDto) -> Unit,
    firstFocus: FocusRequester?,
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(text = "Shows", style = MaterialTheme.typography.headlineSmall)
        LazyRow(
            horizontalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceMd.dp),
            contentPadding =
                PaddingValues(
                    horizontal = PlixSafeInsets.lazyRowHorizontalContentPaddingDp.dp,
                ),
        ) {
            items(shows, key = { it.id }) { show ->
                val focus = firstFocus
                StandardCardContainer(
                    imageCard = { interactionSource ->
                        Card(
                            onClick = { onOpenShow(show) },
                            modifier =
                                Modifier
                                    .width(140.dp)
                                    .height(210.dp)
                                    .then(
                                        if (focus != null && show.id == shows.first().id) {
                                            Modifier.focusRequester(focus)
                                        } else {
                                            Modifier
                                        },
                                    ),
                            interactionSource = interactionSource,
                            scale = plixCardScale(),
                            shape = plixCardShape(),
                            border = plixCardBorder(),
                            glow = plixCardGlow(),
                            colors =
                                CardDefaults.colors(
                                    containerColor = MaterialTheme.colorScheme.surface,
                                ),
                        ) {
                            MoviePoster(
                                request = moviePosterRequest(show.posterUrl, baseUrl, token),
                                certSha256 = certSha256,
                                contentDescription = show.title,
                                modifier =
                                    Modifier
                                        .width(140.dp)
                                        .height(210.dp),
                            )
                        }
                    },
                    title = { Text(show.title) },
                )
            }
        }
    }
}

@Composable
private fun MoviePoster(
    request: MoviePosterRequest?,
    certSha256: String?,
    contentDescription: String,
    modifier: Modifier = Modifier,
) {
    var bitmap by remember(request) { mutableStateOf<ImageBitmap?>(null) }
    LaunchedEffect(request, certSha256) {
        bitmap =
            if (request == null) {
                null
            } else {
                withContext(Dispatchers.IO) {
                    runCatching {
                        fetchPosterBytes(request, certSha256)
                            ?.let { BitmapFactory.decodeByteArray(it, 0, it.size) }
                            ?.asImageBitmap()
                    }.getOrNull()
                }
            }
    }
    val decoded = bitmap
    if (decoded != null) {
        Image(
            bitmap = decoded,
            contentDescription = contentDescription,
            modifier = modifier,
            contentScale = ContentScale.Crop,
        )
    } else {
        Box(modifier = modifier.background(Color.DarkGray))
    }
}

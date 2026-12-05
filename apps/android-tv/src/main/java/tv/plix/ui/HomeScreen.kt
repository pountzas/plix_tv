package tv.plix.ui

import android.graphics.BitmapFactory
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.unit.dp
import androidx.tv.material3.Card
import androidx.tv.material3.CardDefaults
import androidx.tv.material3.MaterialTheme
import androidx.tv.material3.StandardCardContainer
import androidx.tv.material3.Text
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import tv.plix.api.ContinueWatchingItemDto
import tv.plix.api.MovieDto
import tv.plix.api.ShowDto
import tv.plix.ui.theme.PlixDesignTokens
import tv.plix.ui.theme.PlixSafeInsets
import tv.plix.ui.theme.plixCardBorder
import tv.plix.ui.theme.plixCardGlow
import tv.plix.ui.theme.plixCardScale
import tv.plix.ui.theme.plixCardShape

@Composable
fun HomeScreen(
    browseTab: HomeTab,
    movies: List<MovieDto>,
    shows: List<ShowDto>,
    continueWatching: List<ContinueWatchingItemDto>,
    baseUrl: String,
    token: String,
    certSha256: String?,
    onResumeContinue: (ContinueWatchingItemDto) -> Unit,
    onPlay: (MovieDto) -> Unit,
    onOpenShow: (ShowDto) -> Unit,
    modifier: Modifier = Modifier,
) {
    val movieYearById = remember(movies) { movies.associate { it.id to it.year } }
    val firstFocus = remember { FocusRequester() }
    val focusContinueFirst = browseTab == HomeTab.Home && continueWatching.isNotEmpty()
    val focusMoviesFirst = !focusContinueFirst && movies.isNotEmpty()
    val focusShowsFirst =
        !focusContinueFirst &&
            !focusMoviesFirst &&
            shows.isNotEmpty()
    LaunchedEffect(browseTab, movies, shows, continueWatching) {
        if (focusContinueFirst || focusMoviesFirst || focusShowsFirst) {
            firstFocus.requestFocus()
        }
    }

    when (browseTab) {
        HomeTab.Movies ->
            MoviesGrid(
                movies = movies,
                baseUrl = baseUrl,
                token = token,
                certSha256 = certSha256,
                onPlay = onPlay,
                firstFocus = firstFocus,
                modifier = modifier,
            )
        HomeTab.TvShows ->
            ShowsGrid(
                shows = shows,
                baseUrl = baseUrl,
                token = token,
                certSha256 = certSha256,
                onOpenShow = onOpenShow,
                firstFocus = firstFocus,
                modifier = modifier,
            )
        HomeTab.Home ->
            LazyColumn(
                modifier = modifier.fillMaxSize(),
                verticalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceLg.dp),
            ) {
                if (movies.isEmpty() && shows.isEmpty() && continueWatching.isEmpty()) {
                    item {
                        Text(
                            text = "No movies or shows in library",
                            style = MaterialTheme.typography.headlineSmall,
                        )
                    }
                }
                if (continueWatching.isNotEmpty()) {
                    item {
                        ContinueWatchingRow(
                            items = continueWatching,
                            movieYearById = movieYearById,
                            baseUrl = baseUrl,
                            token = token,
                            certSha256 = certSha256,
                            onResume = onResumeContinue,
                            firstFocus = firstFocus,
                        )
                    }
                }
                if (movies.isNotEmpty()) {
                    item {
                        MoviesRow(
                            title = "Movies · ${movies.size}",
                            movies = movies,
                            baseUrl = baseUrl,
                            token = token,
                            certSha256 = certSha256,
                            onPlay = onPlay,
                            firstFocus = if (focusMoviesFirst) firstFocus else null,
                        )
                    }
                }
                if (shows.isNotEmpty()) {
                    item {
                        ShowsRow(
                            title = "TV Shows · ${shows.size}",
                            shows = shows,
                            baseUrl = baseUrl,
                            token = token,
                            certSha256 = certSha256,
                            onOpenShow = onOpenShow,
                            firstFocus = if (focusShowsFirst) firstFocus else null,
                        )
                    }
                }
            }
        HomeTab.Settings -> Unit
    }
}

@Composable
private fun ContinueWatchingRow(
    items: List<ContinueWatchingItemDto>,
    movieYearById: Map<String, Int?>,
    baseUrl: String,
    token: String,
    certSha256: String?,
    onResume: (ContinueWatchingItemDto) -> Unit,
    firstFocus: FocusRequester,
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(text = "Continue watching", style = MaterialTheme.typography.headlineSmall)
        LazyRow(
            horizontalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceMd.dp),
            contentPadding =
                PaddingValues(
                    horizontal = PlixSafeInsets.lazyRowHorizontalContentPaddingDp.dp,
                ),
        ) {
            items(items, key = { it.mediaId }) { item ->
                val isFirst = item.mediaId == items.first().mediaId
                val subtitle = continueWatchingCardSubtitle(item, movieYearById)
                val fraction = progressFraction(item.positionMs, item.durationMs)
                StandardCardContainer(
                    imageCard = { interactionSource ->
                        Card(
                            onClick = { onResume(item) },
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
                            Box(modifier = Modifier.fillMaxSize()) {
                                MoviePoster(
                                    request = moviePosterRequest(item.posterUrl, baseUrl, token),
                                    certSha256 = certSha256,
                                    contentDescription = continueWatchingCardTitle(item),
                                    modifier =
                                        Modifier
                                            .width(140.dp)
                                            .height(210.dp),
                                )
                                if (fraction != null) {
                                    Box(
                                        modifier =
                                            Modifier
                                                .fillMaxWidth()
                                                .height(4.dp)
                                                .align(Alignment.BottomCenter)
                                                .background(Color.Black.copy(alpha = 0.35f)),
                                    ) {
                                        Box(
                                            modifier =
                                                Modifier
                                                    .fillMaxHeight()
                                                    .fillMaxWidth(fraction)
                                                    .background(MaterialTheme.colorScheme.primary),
                                        )
                                    }
                                }
                            }
                        }
                    },
                    title = { Text(continueWatchingCardTitle(item)) },
                    subtitle = {
                        if (subtitle.isNotBlank()) {
                            Text(subtitle)
                        }
                    },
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
    firstFocus: FocusRequester?,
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
                MovieStandardCard(
                    posterUrl = movie.posterUrl,
                    contentDescription = movie.title,
                    baseUrl = baseUrl,
                    token = token,
                    certSha256 = certSha256,
                    onClick = { onPlay(movie) },
                    firstFocus = if (isFirst) firstFocus else null,
                    title = { Text(movie.title) },
                    subtitle = { movie.year?.let { year -> Text(year.toString()) } },
                )
            }
        }
    }
}

@Composable
private fun ShowsRow(
    title: String,
    shows: List<ShowDto>,
    baseUrl: String,
    token: String,
    certSha256: String?,
    onOpenShow: (ShowDto) -> Unit,
    firstFocus: FocusRequester?,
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
            items(shows, key = { it.id }) { show ->
                val isFirst = show.id == shows.first().id
                val seasonLabel = showsSeasonLabel(show.seasonCount)
                MovieStandardCard(
                    posterUrl = show.posterUrl,
                    contentDescription = show.title,
                    baseUrl = baseUrl,
                    token = token,
                    certSha256 = certSha256,
                    onClick = { onOpenShow(show) },
                    firstFocus = if (isFirst) firstFocus else null,
                    title = { Text(show.title) },
                    subtitle = {
                        if (seasonLabel.isNotEmpty()) {
                            Text(seasonLabel)
                        }
                    },
                )
            }
        }
    }
}

@Composable
private fun MoviesGrid(
    movies: List<MovieDto>,
    baseUrl: String,
    token: String,
    certSha256: String?,
    onPlay: (MovieDto) -> Unit,
    firstFocus: FocusRequester,
    modifier: Modifier = Modifier,
) {
    if (movies.isEmpty()) {
        Text(
            text = "No movies in library",
            style = MaterialTheme.typography.headlineSmall,
            modifier = modifier,
        )
        return
    }
    PosterGrid(title = "Movies · ${movies.size}", modifier = modifier) {
        items(movies, key = { it.id }) { movie ->
            val isFirst = movie.id == movies.first().id
            MovieStandardCard(
                posterUrl = movie.posterUrl,
                contentDescription = movie.title,
                baseUrl = baseUrl,
                token = token,
                certSha256 = certSha256,
                onClick = { onPlay(movie) },
                firstFocus = if (isFirst) firstFocus else null,
                title = { Text(movie.title) },
                subtitle = { movie.year?.let { year -> Text(year.toString()) } },
            )
        }
    }
}

@Composable
private fun ShowsGrid(
    shows: List<ShowDto>,
    baseUrl: String,
    token: String,
    certSha256: String?,
    onOpenShow: (ShowDto) -> Unit,
    firstFocus: FocusRequester,
    modifier: Modifier = Modifier,
) {
    if (shows.isEmpty()) {
        Text(
            text = "No TV shows in library",
            style = MaterialTheme.typography.headlineSmall,
            modifier = modifier,
        )
        return
    }
    PosterGrid(title = "TV Shows · ${shows.size}", modifier = modifier) {
        items(shows, key = { it.id }) { show ->
            val isFirst = show.id == shows.first().id
            val seasonLabel = showsSeasonLabel(show.seasonCount)
            MovieStandardCard(
                posterUrl = show.posterUrl,
                contentDescription = show.title,
                baseUrl = baseUrl,
                token = token,
                certSha256 = certSha256,
                onClick = { onOpenShow(show) },
                firstFocus = if (isFirst) firstFocus else null,
                title = { Text(show.title) },
                subtitle = {
                    if (seasonLabel.isNotEmpty()) {
                        Text(seasonLabel)
                    }
                },
            )
        }
    }
}

@Composable
private fun PosterGrid(
    title: String,
    modifier: Modifier = Modifier,
    content: androidx.compose.foundation.lazy.grid.LazyGridScope.() -> Unit,
) {
    Column(
        modifier = modifier.fillMaxSize(),
        verticalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceMd.dp),
    ) {
        Text(text = title, style = MaterialTheme.typography.headlineSmall)
        LazyVerticalGrid(
            columns = GridCells.Adaptive(minSize = 148.dp),
            horizontalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceMd.dp),
            verticalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceMd.dp),
            contentPadding =
                PaddingValues(
                    horizontal = PlixSafeInsets.lazyRowHorizontalContentPaddingDp.dp,
                ),
            content = content,
        )
    }
}

@Composable
private fun MovieStandardCard(
    posterUrl: String?,
    contentDescription: String,
    baseUrl: String,
    token: String,
    certSha256: String?,
    onClick: () -> Unit,
    firstFocus: FocusRequester?,
    title: @Composable () -> Unit,
    subtitle: @Composable () -> Unit,
) {
    StandardCardContainer(
        imageCard = { interactionSource ->
            Card(
                onClick = onClick,
                modifier =
                    Modifier
                        .width(140.dp)
                        .height(210.dp)
                        .then(
                            if (firstFocus != null) {
                                Modifier.focusRequester(firstFocus)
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
                    request = moviePosterRequest(posterUrl, baseUrl, token),
                    certSha256 = certSha256,
                    contentDescription = contentDescription,
                    modifier =
                        Modifier
                            .width(140.dp)
                            .height(210.dp),
                )
            }
        },
        title = title,
        subtitle = subtitle,
    )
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
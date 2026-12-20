package tv.plix.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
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
import androidx.compose.foundation.Image
import androidx.tv.material3.Button
import androidx.tv.material3.MaterialTheme
import androidx.tv.material3.Text
import android.graphics.BitmapFactory
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import tv.plix.api.MediaVersionDto
import tv.plix.api.MovieDetailDto
import tv.plix.api.WatchProviderDto
import tv.plix.watch.WatchHandoffStatus
import tv.plix.ui.theme.PlixDesignTokens
import tv.plix.ui.theme.TvScreen
import tv.plix.ui.theme.plixButtonBorder
import tv.plix.ui.theme.plixButtonGlow
import tv.plix.ui.theme.plixButtonScale
import tv.plix.ui.theme.plixButtonShape

@Composable
fun MovieDetailScreen(
    movie: MovieDetailDto,
    baseUrl: String,
    token: String?,
    certSha256: String?,
    loading: Boolean,
    error: String?,
    onResume: () -> Unit,
    onPlayFromStart: () -> Unit,
    watchVisibleProviders: List<WatchProviderDto> = emptyList(),
    watchHiddenProviderNames: List<String> = emptyList(),
    watchProvidersLoading: Boolean = false,
    watchHandoffStatus: WatchHandoffStatus? = null,
    watchFocusHint: String? = null,
    isGreekOperatorProvider: (String) -> Boolean = { false },
    onWatchProviderSelect: (WatchProviderDto) -> Unit = {},
    onWatchProviderFocus: (WatchProviderDto) -> Unit = {},
    versions: List<MediaVersionDto> = emptyList(),
    selectedVersionId: String? = null,
    defaultVersionId: String? = null,
    onVersionSelect: (MediaVersionDto) -> Unit = {},
    modifier: Modifier = Modifier,
) {
    val primaryAudio = movie.audioTracks.firstOrNull()
    val meta = formatMovieHeaderMeta(movie.year, movie.durationMs)
    val chips = formatMovieDetailChips(movie.video, primaryAudio)
    val showResume = shouldShowMovieResume(movie.progressMs) && !movie.watched
    val videoLine = formatVideoFileLine(movie.video)
    val audioLine = formatAudioFileLine(primaryAudio)
    val subtitleLine = formatSubtitleLanguages(movie.subtitleTracks)
    val firstFocus = remember { FocusRequester() }
    val firstFocusKey =
        when {
            showResume -> "resume"
            else -> "play-from-start"
        }
    LaunchedEffect(firstFocusKey) {
        firstFocus.requestFocus()
    }

    TvScreen(modifier = modifier) {
        Column(
            modifier =
                Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceMd.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceLg.dp),
            ) {
                MovieDetailPoster(
                    posterUrl = movie.posterUrl,
                    baseUrl = baseUrl,
                    token = token,
                    certSha256 = certSha256,
                    contentDescription = movie.title,
                    modifier =
                        Modifier
                            .width(120.dp)
                            .height(180.dp),
                )
                Column(
                    verticalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceSm.dp),
                ) {
                    Text(text = movie.title, style = MaterialTheme.typography.headlineMedium)
                    if (meta.isNotEmpty()) {
                        Text(text = meta, style = MaterialTheme.typography.bodyLarge)
                    }
                    if (chips.isNotEmpty()) {
                        Row(horizontalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceSm.dp)) {
                            chips.forEach { chip ->
                                Text(text = chip, style = MaterialTheme.typography.labelLarge)
                            }
                        }
                    }
                    if (error != null) {
                        Text(text = error, style = MaterialTheme.typography.bodyLarge)
                    }
                    if (loading) {
                        Text(text = "Loading", style = MaterialTheme.typography.bodyLarge)
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceSm.dp)) {
                        if (showResume) {
                            Button(
                                onClick = onResume,
                                modifier =
                                    if (firstFocusKey == "resume") {
                                        Modifier.focusRequester(firstFocus)
                                    } else {
                                        Modifier
                                    },
                                scale = plixButtonScale(),
                                shape = plixButtonShape(),
                                border = plixButtonBorder(),
                                glow = plixButtonGlow(),
                            ) {
                                Text(movieResumeButtonLabel(movie.progressMs ?: 0L))
                            }
                        }
                        Button(
                            onClick = onPlayFromStart,
                            modifier =
                                if (firstFocusKey == "play-from-start") {
                                    Modifier.focusRequester(firstFocus)
                                } else {
                                    Modifier
                                },
                            scale = plixButtonScale(),
                            shape = plixButtonShape(),
                            border = plixButtonBorder(),
                            glow = plixButtonGlow(),
                        ) {
                            Text("Play from start")
                        }
                    }
                }
            }
            Column(
                verticalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceXs.dp),
                modifier = Modifier.padding(top = PlixDesignTokens.SpaceSm.dp),
            ) {
                if (movie.fileName.isNotBlank()) {
                    Text(text = "File · ${movie.fileName}", style = MaterialTheme.typography.bodyMedium)
                }
                videoLine?.let { line ->
                    Text(text = "Video · $line", style = MaterialTheme.typography.bodyMedium)
                }
                audioLine?.let { line ->
                    Text(text = "Audio · $line", style = MaterialTheme.typography.bodyMedium)
                }
                subtitleLine?.let { line ->
                    Text(text = "Subtitles · $line", style = MaterialTheme.typography.bodyMedium)
                }
            }
            MovieVersionSection(
                versions = versions,
                selectedVersionId = selectedVersionId,
                defaultVersionId = defaultVersionId,
                onVersionSelect = onVersionSelect,
                modifier = Modifier.padding(top = PlixDesignTokens.SpaceSm.dp),
            )
            if (watchProvidersLoading || watchVisibleProviders.isNotEmpty()) {
                WatchOnRow(
                    visibleProviders = watchVisibleProviders,
                    hiddenProviderNames = watchHiddenProviderNames,
                    baseUrl = baseUrl,
                    token = token,
                    certSha256 = certSha256,
                    loading = watchProvidersLoading,
                    handoffStatus = watchHandoffStatus,
                    focusedHint = watchFocusHint,
                    greekOperatorNames =
                        watchVisibleProviders
                            .map { it.name }
                            .filter(isGreekOperatorProvider)
                            .toSet(),
                    onProviderSelect = onWatchProviderSelect,
                    onProviderFocus = onWatchProviderFocus,
                    modifier = Modifier.padding(top = PlixDesignTokens.SpaceMd.dp),
                )
            }
        }
    }
}

@Composable
private fun MovieDetailPoster(
    posterUrl: String?,
    baseUrl: String,
    token: String?,
    certSha256: String?,
    contentDescription: String,
    modifier: Modifier = Modifier,
) {
    val request =
        remember(posterUrl, baseUrl, token) {
            moviePosterRequest(posterUrl, baseUrl, token.orEmpty())
        }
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
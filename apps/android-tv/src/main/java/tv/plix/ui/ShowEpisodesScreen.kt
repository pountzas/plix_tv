package tv.plix.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.unit.dp
import androidx.compose.foundation.Image
import androidx.tv.material3.Button
import androidx.tv.material3.Card
import androidx.tv.material3.CardDefaults
import androidx.tv.material3.MaterialTheme
import androidx.tv.material3.Text
import android.graphics.BitmapFactory
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import tv.plix.api.EpisodeDto
import tv.plix.api.SeasonSummaryDto
import tv.plix.api.WatchProviderDto
import tv.plix.watch.WatchHandoffStatus
import tv.plix.ui.theme.PlixDesignTokens
import tv.plix.ui.theme.TvScreen
import tv.plix.ui.theme.PlixFocusSpec
import tv.plix.ui.theme.plixButtonBorder
import tv.plix.ui.theme.plixButtonGlow
import tv.plix.ui.theme.plixButtonScale
import tv.plix.ui.theme.plixButtonShape
import tv.plix.ui.theme.plixCardBorder
import tv.plix.ui.theme.plixCardGlow
import tv.plix.ui.theme.plixCardScale
import tv.plix.ui.theme.plixCardShape

@Composable
fun ShowEpisodesScreen(
    showTitle: String,
    seasonCount: Int,
    episodeCount: Int,
    expectedEpisodeCount: Int = episodeCount,
    posterUrl: String?,
    baseUrl: String,
    token: String?,
    certSha256: String?,
    seasons: List<SeasonSummaryDto>,
    resumeEpisode: EpisodeDto?,
    episodes: List<EpisodeDto>,
    loading: Boolean,
    error: String?,
    onResume: (EpisodeDto) -> Unit,
    onPlayFromStart: (EpisodeDto) -> Unit,
    onPlayEpisode: (EpisodePlayRow) -> Unit,
    watchVisibleProviders: List<WatchProviderDto> = emptyList(),
    watchHiddenProviderNames: List<String> = emptyList(),
    watchProvidersLoading: Boolean = false,
    watchHandoffStatus: WatchHandoffStatus? = null,
    watchFocusHint: String? = null,
    isGreekOperatorProvider: (String) -> Boolean = { false },
    onWatchProviderSelect: (WatchProviderDto) -> Unit = {},
    onWatchProviderFocus: (WatchProviderDto) -> Unit = {},
    modifier: Modifier = Modifier,
) {
    val seasonNumbers = remember(seasons, episodes) { seasonNumbersFromShow(seasons, episodes) }
    var selectedSeason by remember(seasonNumbers) { mutableIntStateOf(seasonNumbers.firstOrNull() ?: 1) }
    LaunchedEffect(seasonNumbers) {
        if (seasonNumbers.isNotEmpty() && selectedSeason !in seasonNumbers) {
            selectedSeason = seasonNumbers.first()
        }
    }

    val visibleRows =
        remember(episodes, selectedSeason) {
            episodePlayRows(episodesForSeason(episodes, selectedSeason))
        }
    val startEpisode = remember(episodes) { firstEpisode(episodes) }
    val meta = formatShowMeta(seasonCount, episodeCount, expectedEpisodeCount)
    val firstPlayableRow = remember(visibleRows) { visibleRows.firstOrNull { !it.missing } }
    val firstFocus = remember { FocusRequester() }
    val firstFocusKey =
        when {
            resumeEpisode != null -> "resume"
            startEpisode != null -> "play-from-start"
            firstPlayableRow != null -> firstPlayableRow.mediaId
            seasonNumbers.isNotEmpty() -> "season-${seasonNumbers.first()}"
            else -> null
        }
    LaunchedEffect(firstFocusKey) {
        if (firstFocusKey != null) {
            firstFocus.requestFocus()
        }
    }

    TvScreen(modifier = modifier) {
        Column(
            modifier = Modifier.fillMaxSize(),
            verticalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceMd.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceLg.dp),
            ) {
                ShowDetailPoster(
                    posterUrl = posterUrl,
                    baseUrl = baseUrl,
                    token = token,
                    certSha256 = certSha256,
                    contentDescription = showTitle,
                    modifier =
                        Modifier
                            .width(120.dp)
                            .height(180.dp),
                )
                Column(
                    verticalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceSm.dp),
                ) {
                    Text(text = showTitle, style = MaterialTheme.typography.headlineMedium)
                    if (meta.isNotEmpty()) {
                        Text(text = meta, style = MaterialTheme.typography.bodyLarge)
                    }
                    if (error != null) {
                        Text(text = error, style = MaterialTheme.typography.bodyLarge)
                    }
                    if (loading) {
                        Text(text = "Loading episodes", style = MaterialTheme.typography.bodyLarge)
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceSm.dp)) {
                        if (resumeEpisode != null) {
                            Button(
                                onClick = { onResume(resumeEpisode) },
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
                                Text(resumeButtonLabel(resumeEpisode))
                            }
                        }
                        if (startEpisode != null) {
                            Button(
                                onClick = { onPlayFromStart(startEpisode) },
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
            }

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
                )
            }

            if (!loading && episodes.isEmpty() && error == null) {
                Text(text = "No episodes yet", style = MaterialTheme.typography.bodyLarge)
            } else if (seasonNumbers.isNotEmpty()) {
                Row(
                    modifier = Modifier.fillMaxSize(),
                    horizontalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceMd.dp),
                ) {
                    LazyColumn(
                        modifier = Modifier.width(200.dp).fillMaxHeight(),
                        verticalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceSm.dp),
                    ) {
                        items(seasonNumbers, key = { it }) { seasonNumber ->
                            val selected = seasonNumber == selectedSeason
                            val seasonSummary = seasonSummaryFor(seasons, seasonNumber)
                            Button(
                                onClick = { selectedSeason = seasonNumber },
                                modifier =
                                    when {
                                        firstFocusKey == "season-$seasonNumber" ->
                                            Modifier.focusRequester(firstFocus)
                                        else -> Modifier
                                    },
                                scale = plixButtonScale(),
                                shape = plixButtonShape(),
                                border = plixButtonBorder(),
                                glow = plixButtonGlow(),
                            ) {
                                Text(
                                    text = seasonTabLabel(seasonNumber, seasonSummary),
                                    style =
                                        if (selected) {
                                            MaterialTheme.typography.titleMedium
                                        } else {
                                            MaterialTheme.typography.bodyLarge
                                        },
                                )
                            }
                        }
                    }
                    LazyColumn(
                        modifier = Modifier.weight(1f).fillMaxHeight(),
                        verticalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceSm.dp),
                    ) {
                        items(visibleRows, key = { it.mediaId }) { episode ->
                            val rowModifier =
                                if (firstFocusKey == episode.mediaId) {
                                    Modifier.focusRequester(firstFocus)
                                } else {
                                    Modifier
                                }
                            if (episode.missing) {
                                MissingEpisodeRow(
                                    label = episode.label,
                                    tag = episode.progressTag,
                                    modifier = rowModifier,
                                )
                            } else {
                                Button(
                                    onClick = { onPlayEpisode(episode) },
                                    modifier = rowModifier,
                                    scale = plixButtonScale(),
                                    shape = plixButtonShape(),
                                    border = plixButtonBorder(),
                                    glow = plixButtonGlow(),
                                ) {
                                    EpisodeRowText(episode.label, episode.progressTag)
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun EpisodeRowText(
    label: String,
    progressTag: String?,
) {
    Column {
        Text(label)
        if (progressTag != null) {
            Text(
                text = progressTag,
                style = MaterialTheme.typography.bodyMedium,
            )
        }
    }
}

@Composable
private fun MissingEpisodeRow(
    label: String,
    tag: String?,
    modifier: Modifier = Modifier,
) {
    val cornerRadius = PlixFocusSpec.containerCornerRadiusDp.dp
    val rowShape = RoundedCornerShape(cornerRadius)
    val dashEffect = PathEffect.dashPathEffect(floatArrayOf(12f, 8f))
    Card(
        onClick = {},
        modifier =
            modifier
                .fillMaxWidth()
                .drawBehind {
                    val strokeWidth = 1.dp.toPx()
                    val inset = strokeWidth / 2f
                    drawRoundRect(
                        color = Color(PlixDesignTokens.Border),
                        topLeft = Offset(inset, inset),
                        size =
                            Size(
                                size.width - strokeWidth,
                                size.height - strokeWidth,
                            ),
                        cornerRadius = CornerRadius(cornerRadius.toPx()),
                        style =
                            Stroke(
                                width = strokeWidth,
                                pathEffect = dashEffect,
                            ),
                    )
                },
        scale = plixCardScale(),
        shape = plixCardShape(),
        border = plixCardBorder(),
        glow = plixCardGlow(),
        colors =
            CardDefaults.colors(
                containerColor = Color(PlixDesignTokens.Surface),
            ),
    ) {
        Column(modifier = Modifier.padding(PlixDesignTokens.SpaceMd.dp)) {
            Text(
                text = label,
                style = MaterialTheme.typography.bodyLarge,
                color = Color(PlixDesignTokens.TextSecondary),
            )
            if (tag != null) {
                Text(
                    text = tag,
                    style = MaterialTheme.typography.bodyMedium,
                    color = Color(PlixDesignTokens.TextMuted),
                )
            }
        }
    }
}

@Composable
private fun ShowDetailPoster(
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
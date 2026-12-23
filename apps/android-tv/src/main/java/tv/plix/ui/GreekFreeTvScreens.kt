package tv.plix.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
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
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.tv.material3.Button
import androidx.tv.material3.Card
import androidx.tv.material3.CardDefaults
import androidx.tv.material3.MaterialTheme
import androidx.tv.material3.StandardCardContainer
import androidx.tv.material3.Text
import android.annotation.SuppressLint
import android.content.Intent
import android.net.Uri
import android.view.ViewGroup
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import tv.plix.R
import tv.plix.api.ContinueWatchingItemDto
import tv.plix.api.GreekFreeTvChannelDto
import tv.plix.greekfree.GreekFreeTvShowGroup
import tv.plix.greekfree.greekChannelDisplayName
import tv.plix.greekfree.greekFreeTvPosterUrl
import tv.plix.greekfree.groupGreekFreeTvShows
import tv.plix.ui.theme.PlixDesignTokens
import tv.plix.ui.theme.PlixSafeInsets
import tv.plix.ui.theme.plixButtonBorder
import tv.plix.ui.theme.plixButtonGlow
import tv.plix.ui.theme.plixButtonScale
import tv.plix.ui.theme.plixButtonShape
import tv.plix.ui.theme.plixCardBorder
import tv.plix.ui.theme.plixCardGlow
import tv.plix.ui.theme.plixCardScale
import tv.plix.ui.theme.plixCardShape

@Composable
fun GreekFreeTvHomeScreen(
    catalog: List<GreekFreeTvChannelDto>,
    continueWatching: List<ContinueWatchingItemDto>,
    baseUrl: String,
    token: String,
    certSha256: String?,
    onOpenShow: (GreekFreeTvShowGroup) -> Unit,
    onPlayEpisode: (GreekFreeTvChannelDto) -> Unit,
    onMarkWatched: (GreekFreeTvChannelDto) -> Unit,
    modifier: Modifier = Modifier,
) {
    val groups = remember(catalog) { groupGreekFreeTvShows(catalog) }
    val firstFocus = remember { FocusRequester() }
    val catalogById = remember(catalog) { catalog.associateBy { it.id } }
    LaunchedEffect(catalog, continueWatching) {
        if (continueWatching.isNotEmpty() || groups.isNotEmpty()) {
            firstFocus.requestFocus()
        }
    }
    LazyColumn(
        modifier = modifier.fillMaxSize(),
        verticalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceLg.dp),
    ) {
        if (catalog.isEmpty()) {
            item {
                Text(
                    text = stringResource(R.string.greek_free_tv_empty),
                    style = MaterialTheme.typography.headlineSmall,
                )
            }
        }
        if (continueWatching.isNotEmpty()) {
            item {
                GreekFreeTvContinueRow(
                    items = continueWatching,
                    catalogById = catalogById,
                    baseUrl = baseUrl,
                    token = token,
                    certSha256 = certSha256,
                    onPlayEpisode = onPlayEpisode,
                    onMarkWatched = onMarkWatched,
                    onOpenShow = { item ->
                        val channel = catalogById[item.mediaId] ?: return@GreekFreeTvContinueRow
                        val group =
                            groupGreekFreeTvShows(catalog).firstOrNull { show ->
                                show.episodes.any { ep -> ep.id == channel.id }
                            }
                        if (group != null) {
                            onOpenShow(group)
                        }
                    },
                    firstFocus = firstFocus,
                )
            }
        }
        items(groups, key = { "${it.channelId}:${it.showTitle}" }) { group ->
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    text = "${greekChannelDisplayName(group.channelId)} · ${group.showTitle}",
                    style = MaterialTheme.typography.titleMedium,
                )
                LazyRow(
                    horizontalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceMd.dp),
                    contentPadding =
                        PaddingValues(horizontal = PlixSafeInsets.lazyRowHorizontalContentPaddingDp.dp),
                ) {
                    items(group.episodes, key = { it.id }) { episode ->
                        val isFirst =
                            continueWatching.isEmpty() &&
                                group == groups.first() &&
                                episode.id == group.episodes.first().id
                        StandardCardContainer(
                            imageCard = { interactionSource ->
                                Card(
                                    onClick = { onOpenShow(group) },
                                    modifier =
                                        Modifier
                                            .width(140.dp)
                                            .height(210.dp)
                                            .then(
                                                if (isFirst) {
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
                                        request =
                                            moviePosterRequest(
                                                greekFreeTvPosterUrl(episode.posterImageId, baseUrl),
                                                baseUrl,
                                                token,
                                            ),
                                        certSha256 = certSha256,
                                        contentDescription = episode.title,
                                        modifier = Modifier.fillMaxSize(),
                                    )
                                }
                            },
                            title = { Text(episode.title) },
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun GreekFreeTvContinueRow(
    items: List<ContinueWatchingItemDto>,
    catalogById: Map<String, GreekFreeTvChannelDto>,
    baseUrl: String,
    token: String,
    certSha256: String?,
    onPlayEpisode: (GreekFreeTvChannelDto) -> Unit,
    onMarkWatched: (GreekFreeTvChannelDto) -> Unit,
    onOpenShow: (ContinueWatchingItemDto) -> Unit,
    firstFocus: FocusRequester,
) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            text = stringResource(R.string.greek_free_tv_continue_watching),
            style = MaterialTheme.typography.headlineSmall,
        )
        LazyRow(
            horizontalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceMd.dp),
            contentPadding =
                PaddingValues(horizontal = PlixSafeInsets.lazyRowHorizontalContentPaddingDp.dp),
        ) {
            items(items, key = { it.mediaId }) { item ->
                val episode = catalogById[item.mediaId]
                val isFirst = item.mediaId == items.first().mediaId
                if (episode == null) {
                    return@items
                }
                StandardCardContainer(
                    imageCard = { interactionSource ->
                        Card(
                            onClick = { onPlayEpisode(episode) },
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
                                request =
                                    moviePosterRequest(
                                        greekFreeTvPosterUrl(episode.posterImageId, baseUrl),
                                        baseUrl,
                                        token,
                                    ),
                                certSha256 = certSha256,
                                contentDescription = episode.title,
                                modifier = Modifier.fillMaxSize(),
                            )
                        }
                    },
                    title = { Text(episode.title) },
                )
            }
        }
    }
}

@Composable
fun GreekFreeTvShowScreen(
    group: GreekFreeTvShowGroup,
    continueWatchingIds: Set<String>,
    baseUrl: String,
    token: String,
    certSha256: String?,
    onPlay: (GreekFreeTvChannelDto) -> Unit,
    onMarkWatched: (GreekFreeTvChannelDto) -> Unit,
    onBack: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val primaryFocus = remember { FocusRequester() }
    LaunchedEffect(group) { primaryFocus.requestFocus() }
    BackHandler(onBack = onBack)
    LazyColumn(
        modifier = modifier.fillMaxSize(),
        verticalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceMd.dp),
    ) {
        item {
            Text(
                text = "${greekChannelDisplayName(group.channelId)} · ${group.showTitle}",
                style = MaterialTheme.typography.headlineMedium,
            )
        }
        items(group.episodes, key = { it.id }) { episode ->
            val isFirst = episode.id == group.episodes.first().id
            RowActionEpisode(
                episode = episode,
                baseUrl = baseUrl,
                token = token,
                certSha256 = certSha256,
                highlighted = episode.id in continueWatchingIds,
                modifier = if (isFirst) Modifier.focusRequester(primaryFocus) else Modifier,
                onPlay = { onPlay(episode) },
                onMarkWatched = { onMarkWatched(episode) },
            )
        }
    }
}

@Composable
private fun RowActionEpisode(
    episode: GreekFreeTvChannelDto,
    baseUrl: String,
    token: String,
    certSha256: String?,
    highlighted: Boolean,
    modifier: Modifier = Modifier,
    onPlay: () -> Unit,
    onMarkWatched: () -> Unit,
) {
    Column(
        modifier = modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Text(
            text = episode.title,
            style =
                if (highlighted) {
                    MaterialTheme.typography.titleLarge
                } else {
                    MaterialTheme.typography.titleMedium
                },
        )
        RowButtons(onPlay = onPlay, onMarkWatched = onMarkWatched)
    }
}

@Composable
private fun RowButtons(
    onPlay: () -> Unit,
    onMarkWatched: () -> Unit,
) {
    androidx.compose.foundation.layout.Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Button(
            onClick = onPlay,
            scale = plixButtonScale(),
            shape = plixButtonShape(),
            border = plixButtonBorder(),
            glow = plixButtonGlow(),
        ) {
            Text(stringResource(R.string.greek_free_tv_play))
        }
        Button(
            onClick = onMarkWatched,
            scale = plixButtonScale(),
            shape = plixButtonShape(),
            border = plixButtonBorder(),
            glow = plixButtonGlow(),
        ) {
            Text(stringResource(R.string.greek_free_tv_mark_watched))
        }
    }
}

@Composable
fun MarkWatchedPromptDialog(
    onConfirm: () -> Unit,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val focus = remember { FocusRequester() }
    LaunchedEffect(Unit) { focus.requestFocus() }
    BackHandler(onBack = onDismiss)
    Box(
        modifier =
            modifier
                .fillMaxSize()
                .background(Color.Black.copy(alpha = 0.72f)),
        contentAlignment = Alignment.Center,
    ) {
        Column(
            modifier = Modifier.padding(PlixDesignTokens.SpaceXl.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceMd.dp),
        ) {
            Text(
                text = stringResource(R.string.greek_free_tv_mark_watched_prompt),
                style = MaterialTheme.typography.headlineMedium,
            )
            Button(
                onClick = onConfirm,
                modifier = Modifier.focusRequester(focus),
                scale = plixButtonScale(),
                shape = plixButtonShape(),
                border = plixButtonBorder(),
                glow = plixButtonGlow(),
            ) {
                Text(stringResource(R.string.greek_free_tv_mark_watched))
            }
            Button(
                onClick = onDismiss,
                scale = plixButtonScale(),
                shape = plixButtonShape(),
                border = plixButtonBorder(),
                glow = plixButtonGlow(),
            ) {
                Text(stringResource(R.string.greek_free_tv_not_yet))
            }
        }
    }
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
fun OfficialPageWebViewScreen(
    officialPageUrl: String,
    onRequestClose: () -> Unit,
    onLoadFailed: () -> Unit,
    onAutoplayTimedOut: () -> Unit,
    modifier: Modifier = Modifier,
) {
    var timedOut by remember(officialPageUrl) { mutableStateOf(false) }
    LaunchedEffect(officialPageUrl) {
        kotlinx.coroutines.delay(45_000L)
        if (!timedOut) {
            timedOut = true
            onAutoplayTimedOut()
        }
    }
    BackHandler(onBack = onRequestClose)
    AndroidView(
        modifier = modifier.fillMaxSize(),
        factory = { context ->
            WebView(context).apply {
                layoutParams =
                    ViewGroup.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT,
                    )
                settings.javaScriptEnabled = true
                settings.domStorageEnabled = true
                settings.mediaPlaybackRequiresUserGesture = false
                webChromeClient = WebChromeClient()
                webViewClient =
                    object : WebViewClient() {
                        override fun onPageFinished(
                            view: WebView?,
                            url: String?,
                        ) {
                            view?.evaluateJavascript(
                                """
                                (function() {
                                  var play = document.querySelector('button[aria-label*="play" i], .play-btn, .vjs-big-play-button, [data-testid*="play"]');
                                  if (play) { play.click(); }
                                  var video = document.querySelector('video');
                                  if (video) {
                                    try { video.play(); } catch (e) {}
                                    if (video.requestFullscreen) { video.requestFullscreen(); }
                                  }
                                })();
                                """.trimIndent(),
                                null,
                            )
                        }

                        override fun onReceivedError(
                            view: WebView?,
                            request: WebResourceRequest?,
                            error: WebResourceError?,
                        ) {
                            if (request?.isForMainFrame == true) {
                                onLoadFailed()
                            }
                        }
                    }
                loadUrl(officialPageUrl)
            }
        },
    )
}

@Composable
fun GreekFreeTvBrowserFallbackScreen(
    officialPageUrl: String,
    onOpenBrowser: () -> Unit,
    onTryAgain: () -> Unit,
    onBack: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val focus = remember { FocusRequester() }
    LaunchedEffect(officialPageUrl) { focus.requestFocus() }
    BackHandler(onBack = onBack)
    Column(
        modifier =
            modifier
                .fillMaxSize()
                .padding(PlixDesignTokens.SpaceXl.dp),
        verticalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceMd.dp, Alignment.CenterVertically),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(
            text = stringResource(R.string.greek_free_tv_browser_fallback_title),
            style = MaterialTheme.typography.headlineMedium,
        )
        Text(
            text = stringResource(R.string.greek_free_tv_browser_fallback_body),
            style = MaterialTheme.typography.bodyLarge,
        )
        Button(
            onClick = onOpenBrowser,
            modifier = Modifier.focusRequester(focus),
            scale = plixButtonScale(),
            shape = plixButtonShape(),
            border = plixButtonBorder(),
            glow = plixButtonGlow(),
        ) {
            Text(stringResource(R.string.greek_free_tv_browser_fallback_title))
        }
        Button(
            onClick = onTryAgain,
            scale = plixButtonScale(),
            shape = plixButtonShape(),
            border = plixButtonBorder(),
            glow = plixButtonGlow(),
        ) {
            Text(stringResource(R.string.greek_free_tv_try_again))
        }
    }
}

@Composable
fun GreekFreeTvHandoffScreen(
    providerName: String,
    packageName: String?,
    officialPageUrl: String,
    isAppInstalled: (String) -> Boolean,
    onLaunchApp: (String) -> Unit,
    onOpenBrowser: (String) -> Unit,
    onBack: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val focus = remember { FocusRequester() }
    val installed = packageName != null && isAppInstalled(packageName)
    LaunchedEffect(providerName) { focus.requestFocus() }
    BackHandler(onBack = onBack)
    Column(
        modifier =
            modifier
                .fillMaxSize()
                .padding(PlixDesignTokens.SpaceXl.dp),
        verticalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceMd.dp, Alignment.CenterVertically),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(text = providerName, style = MaterialTheme.typography.headlineMedium)
        Text(
            text =
                if (installed) {
                    stringResource(R.string.greek_free_tv_open_ertflix)
                } else {
                    stringResource(R.string.greek_free_tv_install_ertflix)
                },
            style = MaterialTheme.typography.bodyLarge,
        )
        if (packageName != null && installed) {
            Button(
                onClick = { onLaunchApp(packageName) },
                modifier = Modifier.focusRequester(focus),
                scale = plixButtonScale(),
                shape = plixButtonShape(),
                border = plixButtonBorder(),
                glow = plixButtonGlow(),
            ) {
                Text(stringResource(R.string.greek_free_tv_open_ertflix))
            }
        } else {
            Button(
                onClick = { onOpenBrowser(officialPageUrl) },
                modifier = Modifier.focusRequester(focus),
                scale = plixButtonScale(),
                shape = plixButtonShape(),
                border = plixButtonBorder(),
                glow = plixButtonGlow(),
            ) {
                Text(stringResource(R.string.greek_free_tv_browser_fallback_title))
            }
        }
    }
}

fun openOfficialPageInBrowser(
    context: android.content.Context,
    url: String,
) {
    context.startActivity(
        Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
    )
}
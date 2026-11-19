package tv.plix.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.unit.dp
import androidx.tv.material3.Button
import androidx.tv.material3.MaterialTheme
import androidx.tv.material3.Text
import tv.plix.api.EpisodeDto
import tv.plix.ui.theme.PlixDesignTokens
import tv.plix.ui.theme.TvScreen
import tv.plix.ui.theme.plixButtonBorder
import tv.plix.ui.theme.plixButtonGlow
import tv.plix.ui.theme.plixButtonScale
import tv.plix.ui.theme.plixButtonShape

@Composable
fun ShowEpisodesScreen(
    showTitle: String,
    episodes: List<EpisodeDto>,
    loading: Boolean,
    error: String?,
    onPlay: (EpisodePlayRow) -> Unit,
    modifier: Modifier = Modifier,
) {
    val sections = seasonSections(episodes)
    val firstEpisodeId = sections.firstOrNull()?.episodes?.firstOrNull()?.mediaId
    val firstFocus = remember { FocusRequester() }
    LaunchedEffect(firstEpisodeId) {
        if (firstEpisodeId != null) {
            firstFocus.requestFocus()
        }
    }

    TvScreen(modifier = modifier) {
        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            verticalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceMd.dp),
        ) {
            item {
                Text(text = showTitle, style = MaterialTheme.typography.headlineMedium)
            }
            if (error != null) {
                item {
                    Text(text = error, style = MaterialTheme.typography.bodyLarge)
                }
            }
            if (loading) {
                item {
                    Text(text = "Loading episodes", style = MaterialTheme.typography.bodyLarge)
                }
            } else if (sections.isEmpty() && error == null) {
                item {
                    Text(text = "No episodes yet", style = MaterialTheme.typography.bodyLarge)
                }
            }
            sections.forEach { season ->
                item(key = "season-${season.seasonNumber}") {
                    Text(text = season.heading, style = MaterialTheme.typography.headlineSmall)
                }
                items(season.episodes, key = { it.mediaId }) { episode ->
                    Button(
                        onClick = { onPlay(episode) },
                        modifier =
                            if (episode.mediaId == firstEpisodeId) {
                                Modifier.focusRequester(firstFocus)
                            } else {
                                Modifier
                            },
                        scale = plixButtonScale(),
                        shape = plixButtonShape(),
                        border = plixButtonBorder(),
                        glow = plixButtonGlow(),
                    ) {
                        Text(episode.label)
                    }
                }
            }
        }
    }
}

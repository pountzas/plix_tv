package tv.plix.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.tv.material3.Card
import androidx.tv.material3.CardDefaults
import androidx.tv.material3.MaterialTheme
import androidx.tv.material3.Text
import tv.plix.api.MemoryItemDto
import tv.plix.ui.theme.PlixDesignTokens
import tv.plix.ui.theme.PlixSafeInsets
import tv.plix.ui.theme.plixCardBorder
import tv.plix.ui.theme.plixCardGlow
import tv.plix.ui.theme.plixCardScale
import tv.plix.ui.theme.plixCardShape

private const val MEMORIES_GRID_COLUMNS = 6
private val memoryTileSize = 148.dp

@Composable
fun MemoriesBrowseScreen(
    items: List<MemoryItemDto>,
    baseUrl: String,
    token: String,
    certSha256: String?,
    onOpenPhoto: (MemoryItemDto) -> Unit,
    onPlayVideo: (MemoryItemDto) -> Unit,
    modifier: Modifier = Modifier,
) {
    val sections = remember(items) { groupMemoryItemsByMonth(items) }
    val firstFocus = remember { FocusRequester() }
    val firstItemId = sections.firstOrNull()?.items?.firstOrNull()?.id
    LaunchedEffect(firstItemId) {
        if (firstItemId != null) {
            firstFocus.requestFocus()
        }
    }

    if (items.isEmpty()) {
        Text(
            text = "No photos or videos in Memories",
            style = MaterialTheme.typography.headlineSmall,
            modifier = modifier,
        )
        return
    }

    LazyColumn(
        modifier = modifier.fillMaxSize(),
        verticalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceLg.dp),
        contentPadding =
            PaddingValues(
                horizontal = PlixSafeInsets.lazyRowHorizontalContentPaddingDp.dp,
            ),
    ) {
        items(sections, key = { section -> section.label }) { section ->
            Column(verticalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceMd.dp)) {
                Text(text = section.label, style = MaterialTheme.typography.headlineSmall)
                section.items.chunked(MEMORIES_GRID_COLUMNS).forEach { row ->
                    Row(
                        horizontalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceMd.dp),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        row.forEach { item ->
                            val requestFocus = item.id == firstItemId
                            MemoryTile(
                                item = item,
                                baseUrl = baseUrl,
                                token = token,
                                certSha256 = certSha256,
                                onClick = {
                                    if (isMemoryVideo(item)) {
                                        onPlayVideo(item)
                                    } else {
                                        onOpenPhoto(item)
                                    }
                                },
                                modifier =
                                    if (requestFocus) {
                                        Modifier.focusRequester(firstFocus)
                                    } else {
                                        Modifier
                                    },
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun MemoryTile(
    item: MemoryItemDto,
    baseUrl: String,
    token: String,
    certSha256: String?,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val title = memoryDisplayTitle(item)
    Card(
        onClick = onClick,
        modifier = modifier.width(memoryTileSize).height(memoryTileSize),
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
                request = memoryThumbnailRequest(item, baseUrl, token),
                certSha256 = certSha256,
                contentDescription = title,
                modifier = Modifier.width(memoryTileSize).height(memoryTileSize),
            )
            if (isMemoryVideo(item)) {
                Box(
                    modifier =
                        Modifier
                            .align(Alignment.BottomStart)
                            .padding(PlixDesignTokens.SpaceSm.dp)
                            .background(Color.Black.copy(alpha = 0.65f))
                            .padding(horizontal = 6.dp, vertical = 2.dp),
                ) {
                    Text(
                        text = "Video",
                        style = MaterialTheme.typography.labelSmall,
                        color = Color.White,
                    )
                }
            }
        }
    }
}
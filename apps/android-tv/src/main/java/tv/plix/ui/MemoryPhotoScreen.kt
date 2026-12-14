package tv.plix.ui

import android.graphics.BitmapFactory
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.tv.material3.MaterialTheme
import androidx.tv.material3.Text
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import tv.plix.ui.theme.TvScreen

@Composable
fun MemoryPhotoScreen(
    mediaId: String,
    title: String,
    baseUrl: String,
    token: String,
    certSha256: String?,
    onBack: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val request = remember(mediaId, baseUrl, token) { moviePosterRequest(streamUrlPath(mediaId), baseUrl, token) }
    var bitmap by remember(request) { mutableStateOf<ImageBitmap?>(null) }
    var loadFailed by remember(request) { mutableStateOf(false) }

    LaunchedEffect(request, certSha256) {
        loadFailed = false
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
        if (bitmap == null && request != null) {
            loadFailed = true
        }
    }

    BackHandler { onBack() }

    TvScreen(modifier = modifier) {
        Box(
            modifier =
                Modifier
                    .fillMaxSize()
                    .background(Color.Black),
            contentAlignment = Alignment.Center,
        ) {
            val decoded = bitmap
            when {
                decoded != null ->
                    Image(
                        bitmap = decoded,
                        contentDescription = title,
                        modifier = Modifier.fillMaxSize(),
                        contentScale = ContentScale.Fit,
                    )
                loadFailed ->
                    Text(
                        text = "Could not load photo",
                        style = MaterialTheme.typography.headlineSmall,
                        color = MaterialTheme.colorScheme.onBackground,
                    )
                else ->
                    Text(
                        text = "Loading…",
                        style = MaterialTheme.typography.bodyLarge,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
            }
        }
    }
}
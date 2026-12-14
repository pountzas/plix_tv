package tv.plix.ui

import android.graphics.BitmapFactory
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

@Composable
internal fun MoviePoster(
    request: MoviePosterRequest?,
    certSha256: String?,
    contentDescription: String,
    modifier: Modifier = Modifier,
    maxDecodeDimensionPx: Int? = null,
) {
    var bitmap by remember(request, maxDecodeDimensionPx) { mutableStateOf<ImageBitmap?>(null) }
    LaunchedEffect(request, certSha256, maxDecodeDimensionPx) {
        bitmap =
            if (request == null) {
                null
            } else {
                withContext(Dispatchers.IO) {
                    runCatching {
                        fetchPosterBytes(request, certSha256)
                            ?.let { bytes -> decodePosterBytes(bytes, maxDecodeDimensionPx) }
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

internal fun decodePosterBytes(
    bytes: ByteArray,
    maxDecodeDimensionPx: Int?,
) =
    if (maxDecodeDimensionPx != null) {
        decodeImageBytesForDisplay(bytes, maxDecodeDimensionPx)
    } else {
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
    }
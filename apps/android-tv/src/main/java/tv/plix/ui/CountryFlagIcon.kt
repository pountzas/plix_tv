package tv.plix.ui

import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.Dp
import coil.compose.AsyncImage
import coil.decode.SvgDecoder
import coil.request.ImageRequest

@Composable
fun CountryFlagIcon(
  countryCode: String,
  modifier: Modifier = Modifier,
  size: Dp,
) {
  val context = LocalContext.current
  val assetPath = "file:///android_asset/flags/${countryCode.lowercase()}.svg"
  val request =
    ImageRequest.Builder(context)
      .data(assetPath)
      .decoderFactory(SvgDecoder.Factory())
      .build()
  AsyncImage(
    model = request,
    contentDescription = null,
    modifier = modifier.size(size),
    contentScale = ContentScale.Fit,
  )
}
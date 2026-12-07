package tv.plix.ui

import android.graphics.BitmapFactory
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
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
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.foundation.Image
import androidx.tv.material3.Card
import androidx.tv.material3.CardDefaults
import androidx.tv.material3.MaterialTheme
import androidx.tv.material3.StandardCardContainer
import androidx.tv.material3.Text
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import tv.plix.api.WatchProviderDto
import tv.plix.watch.WatchHandoffStatus
import tv.plix.ui.theme.PlixDesignTokens
import tv.plix.ui.theme.PlixSafeInsets
import tv.plix.ui.theme.plixCardBorder
import tv.plix.ui.theme.plixCardGlow
import tv.plix.ui.theme.plixCardScale
import tv.plix.ui.theme.plixCardShape

@Composable
fun WatchOnRow(
  visibleProviders: List<WatchProviderDto>,
  hiddenProviderNames: List<String>,
  baseUrl: String,
  token: String?,
  certSha256: String?,
  loading: Boolean,
  handoffStatus: WatchHandoffStatus?,
  focusedHint: String?,
  greekOperatorNames: Set<String>,
  onProviderSelect: (WatchProviderDto) -> Unit,
  onProviderFocus: (WatchProviderDto) -> Unit,
  modifier: Modifier = Modifier,
) {
  if (!loading && visibleProviders.isEmpty()) {
    return
  }

  Column(
    modifier = modifier,
    verticalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceSm.dp),
  ) {
    Text(text = watchOnSectionTitle(), style = MaterialTheme.typography.headlineSmall)
    if (loading) {
      Text(text = "Loading services", style = MaterialTheme.typography.bodyMedium)
    } else {
      LazyRow(
        horizontalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceMd.dp),
        contentPadding =
          PaddingValues(horizontal = PlixSafeInsets.lazyRowHorizontalContentPaddingDp.dp),
      ) {
        items(visibleProviders, key = { it.providerId }) { provider ->
          WatchProviderTile(
            provider = provider,
            baseUrl = baseUrl,
            token = token,
            certSha256 = certSha256,
            showGreekBadge = greekOperatorNames.contains(provider.name),
            onClick = { onProviderSelect(provider) },
            onFocus = { onProviderFocus(provider) },
          )
        }
      }
    }
    notOnYourServicesNote(hiddenProviderNames)?.let { note ->
      Text(text = note, style = MaterialTheme.typography.bodyMedium, color = Color(PlixDesignTokens.TextSecondary))
    }
    focusedHint?.let { hint ->
      Text(text = hint, style = MaterialTheme.typography.bodyLarge)
    }
    handoffStatus?.let { status ->
      Text(
        text = status.message,
        style = MaterialTheme.typography.bodyLarge,
        color =
          if (status.isError) {
            Color(PlixDesignTokens.Danger)
          } else {
            Color(PlixDesignTokens.TextPrimary)
          },
      )
    }
    Text(
      text = watchProvidersAttribution(),
      style = MaterialTheme.typography.labelMedium,
      color = Color(PlixDesignTokens.TextMuted),
      modifier = Modifier.padding(top = PlixDesignTokens.SpaceXs.dp),
    )
  }
}

@Composable
private fun WatchProviderTile(
  provider: WatchProviderDto,
  baseUrl: String,
  token: String?,
  certSha256: String?,
  showGreekBadge: Boolean,
  onClick: () -> Unit,
  onFocus: () -> Unit,
) {
  StandardCardContainer(
    imageCard = { interactionSource ->
      Card(
        onClick = onClick,
        modifier =
          Modifier
            .width(120.dp)
            .height(72.dp)
            .onFocusChanged { state ->
              if (state.isFocused) {
                onFocus()
              }
            },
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
          ProviderLogo(
            logoUrl = provider.logoUrl,
            baseUrl = baseUrl,
            token = token,
            certSha256 = certSha256,
            contentDescription = provider.name,
            modifier = Modifier.fillMaxSize(),
          )
          if (showGreekBadge) {
            Text(
              text = "GR",
              style = MaterialTheme.typography.labelSmall,
              modifier =
                Modifier
                  .align(Alignment.TopEnd)
                  .padding(PlixDesignTokens.SpaceXs.dp)
                  .background(Color(PlixDesignTokens.SurfaceRaised)),
            )
          }
        }
      }
    },
    title = {
      Text(
        text = provider.name,
        maxLines = 1,
        overflow = TextOverflow.Ellipsis,
      )
    },
  )
}

@Composable
private fun ProviderLogo(
  logoUrl: String?,
  baseUrl: String,
  token: String?,
  certSha256: String?,
  contentDescription: String,
  modifier: Modifier = Modifier,
) {
  val request =
    remember(logoUrl, baseUrl, token) {
      moviePosterRequest(logoUrl, baseUrl, token.orEmpty())
    }
  var bitmap by remember(request) { mutableStateOf<ImageBitmap?>(null) }
  LaunchedEffect(request, certSha256) {
    bitmap =
      if (request == null) {
        null
      } else {
        withContext(Dispatchers.IO) {
          runCatching {
            fetchPosterBytes(request, certSha256)?.let { bytes ->
              BitmapFactory.decodeByteArray(bytes, 0, bytes.size)?.asImageBitmap()
            }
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
      contentScale = ContentScale.Fit,
    )
  } else {
    Box(modifier = modifier.background(Color.DarkGray))
  }
}
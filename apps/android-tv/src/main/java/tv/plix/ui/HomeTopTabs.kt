package tv.plix.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.unit.dp
import androidx.tv.material3.Button
import androidx.tv.material3.ButtonDefaults
import androidx.tv.material3.MaterialTheme
import androidx.tv.material3.Text
import coil.compose.AsyncImage
import coil.decode.SvgDecoder
import coil.request.ImageRequest
import tv.plix.ui.theme.PlixDesignTokens
import tv.plix.ui.theme.plixButtonBorder
import tv.plix.ui.theme.plixButtonGlow
import tv.plix.ui.theme.plixButtonScale
import tv.plix.ui.theme.plixButtonShape

/** Paper Android TV frame `M1-0` gear outline. */
internal const val SETTINGS_GEAR_OUTLINE_PATH =
    "M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"

internal fun homeTopTabLabel(tab: HomeTab): String =
    when (tab) {
        HomeTab.Home -> "Home"
        HomeTab.Movies -> "Movies"
        HomeTab.TvShows -> "TV Shows"
        HomeTab.Memories -> "Memories"
        HomeTab.Settings -> "Settings"
    }

private fun settingsGearSvgMarkup(): String =
    """
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
      <path d="$SETTINGS_GEAR_OUTLINE_PATH" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
    """
        .trimIndent()

@Composable
private fun SettingsGearIcon(modifier: Modifier = Modifier) {
    val context = LocalContext.current
    val dataUri =
        remember {
            val encoded =
                java.net.URLEncoder.encode(settingsGearSvgMarkup(), Charsets.UTF_8.name())
            "data:image/svg+xml,$encoded"
        }
    val request =
        remember(dataUri) {
            ImageRequest.Builder(context)
                .data(dataUri)
                .decoderFactory(SvgDecoder.Factory())
                .build()
        }
    AsyncImage(
        model = request,
        contentDescription = null,
        modifier = modifier.size(20.dp),
        contentScale = ContentScale.Fit,
    )
}

@Composable
fun HomeTopTabs(
    selectedTab: HomeTab,
    onSelect: (HomeTab) -> Unit,
    modifier: Modifier = Modifier,
) {
  Row(
    modifier = modifier.fillMaxWidth().padding(bottom = PlixDesignTokens.SpaceMd.dp),
    horizontalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceMd.dp),
  ) {
    HomeTab.entries.forEach { tab ->
      val active = tab == selectedTab
      val label = homeTopTabLabel(tab)
      Button(
        onClick = { onSelect(tab) },
        modifier =
            Modifier.semantics {
              selected = active
              contentDescription = label
            },
        colors =
            if (active) {
                ButtonDefaults.colors(
                    containerColor = MaterialTheme.colorScheme.primary,
                    contentColor = MaterialTheme.colorScheme.onPrimary,
                )
            } else {
                ButtonDefaults.colors()
            },
        scale = plixButtonScale(),
        shape = plixButtonShape(),
        border = plixButtonBorder(),
        glow = plixButtonGlow(),
      ) {
        if (tab == HomeTab.Settings) {
          Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.Center,
          ) {
            SettingsGearIcon()
            Spacer(modifier = Modifier.width(6.dp))
            Text(text = label)
          }
        } else {
          Text(text = label)
        }
      }
    }
  }
}
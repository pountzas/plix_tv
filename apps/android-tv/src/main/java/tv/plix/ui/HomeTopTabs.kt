package tv.plix.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.tv.material3.Button
import androidx.tv.material3.ButtonDefaults
import androidx.tv.material3.MaterialTheme
import androidx.tv.material3.Text
import tv.plix.ui.theme.PlixDesignTokens
import tv.plix.ui.theme.plixButtonBorder
import tv.plix.ui.theme.plixButtonGlow
import tv.plix.ui.theme.plixButtonScale
import tv.plix.ui.theme.plixButtonShape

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
      Button(
        onClick = { onSelect(tab) },
        modifier = Modifier.semantics { selected = active },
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
        Text(
          text =
            when (tab) {
              HomeTab.Home -> "Home"
              HomeTab.Movies -> "Movies"
              HomeTab.TvShows -> "TV Shows"
              HomeTab.Memories -> "Memories"
              HomeTab.Settings -> "Settings"
            },
        )
      }
    }
  }
}
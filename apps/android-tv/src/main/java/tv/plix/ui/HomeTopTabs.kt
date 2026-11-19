package tv.plix.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.tv.material3.Button
import androidx.tv.material3.Text
import tv.plix.ui.theme.PlixDesignTokens
import tv.plix.ui.theme.plixButtonBorder
import tv.plix.ui.theme.plixButtonGlow
import tv.plix.ui.theme.plixButtonScale
import tv.plix.ui.theme.plixButtonShape

@Composable
fun HomeTopTabs(
    selected: HomeTab,
    onSelect: (HomeTab) -> Unit,
    modifier: Modifier = Modifier,
) {
  Row(
    modifier = modifier.fillMaxWidth().padding(bottom = PlixDesignTokens.SpaceMd.dp),
    horizontalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceMd.dp),
  ) {
    HomeTab.entries.forEach { tab ->
      val active = tab == selected
      Button(
        onClick = { onSelect(tab) },
        scale = plixButtonScale(),
        shape = plixButtonShape(),
        border = plixButtonBorder(),
        glow = plixButtonGlow(),
      ) {
        Text(
          text =
            when (tab) {
              HomeTab.Library -> "Library"
              HomeTab.Settings -> "Settings"
            },
        )
      }
    }
  }
}
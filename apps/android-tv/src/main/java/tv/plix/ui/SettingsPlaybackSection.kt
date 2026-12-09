package tv.plix.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.tv.material3.Button
import androidx.tv.material3.ButtonDefaults
import androidx.tv.material3.MaterialTheme
import androidx.tv.material3.Text
import tv.plix.ui.theme.PlixDesignTokens
import tv.plix.ui.theme.plixButtonBorder
import tv.plix.ui.theme.plixButtonGlow
import tv.plix.ui.theme.plixButtonScale
import tv.plix.ui.theme.plixButtonShape
import tv.plix.watch.WatchRegionOption
import tv.plix.watch.filterWatchRegions

@Composable
fun SettingsPlaybackSection(
  playback: SettingsPlaybackContent,
  onOpenRegionPicker: () -> Unit,
  onToggleProvider: (Int) -> Unit,
  onToggleShowAll: () -> Unit,
  modifier: Modifier = Modifier,
) {
  Column(
    modifier = modifier,
    verticalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceMd.dp),
  ) {
    Text(text = "Where to watch", style = MaterialTheme.typography.headlineSmall)
    Text(text = "Region", style = MaterialTheme.typography.labelMedium, color = Color(0xFF9CA3AF))
    Button(
      onClick = onOpenRegionPicker,
      scale = plixButtonScale(),
      shape = plixButtonShape(),
      border = plixButtonBorder(),
      glow = plixButtonGlow(),
    ) {
      Row(
        horizontalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceSm.dp),
        verticalAlignment = Alignment.CenterVertically,
      ) {
        Text(playback.regionCode)
        CountryFlagIcon(countryCode = playback.regionCode, size = 28.dp)
        Text(playback.regionName)
      }
    }
    Text(
      text = "Services I subscribe to · ${playback.tickedSummary}",
      style = MaterialTheme.typography.labelMedium,
      color = Color(PlixDesignTokens.TextSecondary),
    )
    playback.providerRows.forEach { row ->
      val active = row.isTicked
      Button(
        onClick = { onToggleProvider(row.providerId) },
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
        val prefix = if (active) "✓ " else ""
        Text("$prefix${providerRowLabel(row)}")
      }
    }
    Row(
      modifier = Modifier.fillMaxWidth(),
      horizontalArrangement = Arrangement.SpaceBetween,
      verticalAlignment = Alignment.CenterVertically,
    ) {
      Text(text = "Show all services", style = MaterialTheme.typography.bodyLarge)
      Button(
        onClick = onToggleShowAll,
        modifier = Modifier.semantics { selected = playback.showAllServices },
        colors =
          if (playback.showAllServices) {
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
        Text(if (playback.showAllServices) "On" else "Off")
      }
    }
    Text(
      text = playback.attribution,
      style = MaterialTheme.typography.labelMedium,
      color = Color(PlixDesignTokens.TextMuted),
    )
  }
}

@Composable
fun SettingsRegionPickerDialog(
  currentRegionCode: String,
  onSelect: (String) -> Unit,
  onDismiss: () -> Unit,
) {
  var query by remember { mutableStateOf("") }
  val filtered = remember(query) { filterWatchRegions(query) }
  Dialog(onDismissRequest = onDismiss) {
    Column(
      modifier =
        Modifier
          .fillMaxWidth()
          .heightIn(max = 520.dp),
      verticalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceSm.dp),
    ) {
      Text(text = "Watch region", style = MaterialTheme.typography.headlineSmall)
      BasicTextField(
        value = query,
        onValueChange = { query = it },
        modifier = Modifier.fillMaxWidth(),
        textStyle = MaterialTheme.typography.bodyLarge,
        decorationBox = { inner ->
          if (query.isEmpty()) {
            Text(
              text = "Search by code or name",
              style = MaterialTheme.typography.bodyLarge,
              color = Color(PlixDesignTokens.TextMuted),
            )
          }
          inner()
        },
      )
      LazyColumn(verticalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceXs.dp)) {
        items(filtered, key = WatchRegionOption::code) { entry ->
          val selected = entry.code == currentRegionCode
          Button(
            onClick = {
              onSelect(entry.code)
              onDismiss()
            },
            modifier = Modifier.semantics { this.selected = selected },
            colors =
              if (selected) {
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
            Row(
              horizontalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceMd.dp),
              verticalAlignment = Alignment.CenterVertically,
            ) {
              Text(text = entry.code, style = MaterialTheme.typography.bodyLarge)
              CountryFlagIcon(countryCode = entry.code, size = 24.dp)
              Text(text = entry.name, style = MaterialTheme.typography.bodyLarge)
            }
          }
        }
      }
      if (filtered.isEmpty()) {
        Text(
          text = "No regions match your search.",
          style = MaterialTheme.typography.bodyMedium,
          color = Color(PlixDesignTokens.TextSecondary),
        )
      }
      Button(
        onClick = onDismiss,
        scale = plixButtonScale(),
        shape = plixButtonShape(),
        border = plixButtonBorder(),
        glow = plixButtonGlow(),
      ) {
        Text("Close")
      }
    }
  }
}

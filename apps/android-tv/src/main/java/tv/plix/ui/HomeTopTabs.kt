package tv.plix.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.LocalContentColor
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.tv.material3.Button
import androidx.tv.material3.ButtonDefaults
import androidx.tv.material3.Icon
import androidx.tv.material3.MaterialTheme
import androidx.tv.material3.Text
import tv.plix.ui.theme.PlixDesignTokens
import tv.plix.ui.theme.plixButtonBorder
import tv.plix.ui.theme.plixButtonGlow
import tv.plix.ui.theme.plixButtonScale
import tv.plix.ui.theme.plixButtonShape
/** Paper Android TV frame `M1-0` gear outline. */
internal const val SETTINGS_GEAR_OUTLINE_PATH =
    "M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"

internal const val PAPER_SETTINGS_GEAR_OUTLINE_PATH = SETTINGS_GEAR_OUTLINE_PATH

private const val SETTINGS_GEAR_CENTER_CIRCLE_PATH = "M12,15a3,3 0 1,1 0-6 3,3 0 0,1 0,6z"

private val gearStroke =
    SolidColor(Color.Unspecified)

internal fun settingsGearOutlineParsedNodeCount(): Int =
    PathParser().parsePathString(SETTINGS_GEAR_OUTLINE_PATH).toNodes().size

internal fun settingsGearVectorPathCount(vector: ImageVector): Int =
    vector.root.size

internal fun settingsGearImageVector(): ImageVector =
    ImageVector.Builder(
        name = "SettingsGear",
        defaultWidth = 24.dp,
        defaultHeight = 24.dp,
        viewportWidth = 24f,
        viewportHeight = 24f,
    ).apply {
        val strokeLineWidth = 2f
        val strokeAttrs =
            Triple(gearStroke, StrokeCap.Round, StrokeJoin.Round)
        addPath(
            pathData = PathParser().parsePathString(SETTINGS_GEAR_OUTLINE_PATH).toNodes(),
            fill = null,
            stroke = strokeAttrs.first,
            strokeLineWidth = strokeLineWidth,
            strokeLineCap = strokeAttrs.second,
            strokeLineJoin = strokeAttrs.third,
        )
        addPath(
            pathData = PathParser().parsePathString(SETTINGS_GEAR_CENTER_CIRCLE_PATH).toNodes(),
            fill = null,
            stroke = strokeAttrs.first,
            strokeLineWidth = strokeLineWidth,
            strokeLineCap = strokeAttrs.second,
            strokeLineJoin = strokeAttrs.third,
        )
    }.build()

internal fun homeTopTabLabel(
    tab: HomeTab,
    greekFreeTvTabLabel: String,
): String =
    when (tab) {
        HomeTab.Home -> "Home"
        HomeTab.Movies -> "Movies"
        HomeTab.TvShows -> "TV Shows"
        HomeTab.GreekFreeTv -> greekFreeTvTabLabel
        HomeTab.Memories -> "Memories"
        HomeTab.Settings -> "Settings"
    }

@Composable
private fun SettingsGearIcon(modifier: Modifier = Modifier) {
    val tint = LocalContentColor.current
    val vector = remember(tint) { settingsGearImageVector() }
    Icon(
        imageVector = vector,
        contentDescription = null,
        modifier = modifier.size(20.dp),
        tint = tint,
    )
}

@Composable
fun HomeTopTabs(
    selectedTab: HomeTab,
    onSelect: (HomeTab) -> Unit,
    showGreekFreeTvTab: Boolean,
    greekFreeTvTabLabel: String,
    modifier: Modifier = Modifier,
) {
  val tabs =
      remember(showGreekFreeTvTab) {
        HomeTab.entries.filter { tab ->
          tab != HomeTab.GreekFreeTv || showGreekFreeTvTab
        }
      }
  Row(
    modifier = modifier.fillMaxWidth().padding(bottom = PlixDesignTokens.SpaceMd.dp),
    horizontalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceMd.dp),
  ) {
    tabs.forEach { tab ->
      val active = tab == selectedTab
      val label = homeTopTabLabel(tab, greekFreeTvTabLabel)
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
package tv.plix.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.tv.material3.MaterialTheme
import androidx.tv.material3.Text
import tv.plix.ui.theme.PlixDesignTokens
import tv.plix.ui.theme.PlixSafeInsets

@Composable
fun PlayerTrackSideSheet(
    visible: Boolean,
    title: String,
    labels: List<String>,
    focusedIndex: Int,
    modifier: Modifier = Modifier,
) {
    if (!visible || labels.isEmpty()) {
        return
    }
    Column(
        modifier =
            modifier
                .fillMaxHeight()
                .width(320.dp)
                .background(Color(0xE6000000))
                .padding(PlixSafeInsets.contentPadding())
                .padding(PlixDesignTokens.SpaceXl.dp),
    ) {
        Text(
            text = title,
            style = MaterialTheme.typography.titleMedium,
            color = Color(PlixDesignTokens.Accent),
        )
        labels.forEachIndexed { index, label ->
            val color =
                if (index == focusedIndex) {
                    Color(PlixDesignTokens.AccentStrong)
                } else {
                    Color(PlixDesignTokens.TextPrimary)
                }
            Text(
                text = label,
                style = MaterialTheme.typography.bodyLarge,
                color = color,
                modifier = Modifier.padding(vertical = PlixDesignTokens.SpaceSm.dp),
            )
        }
    }
}
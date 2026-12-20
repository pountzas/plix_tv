package tv.plix.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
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
import tv.plix.api.MediaVersionDto
import tv.plix.playback.formatMovieVersionRowLabel
import tv.plix.playback.shouldShowMovieVersionPicker
import tv.plix.ui.theme.PlixDesignTokens
import tv.plix.ui.theme.plixButtonBorder
import tv.plix.ui.theme.plixButtonGlow
import tv.plix.ui.theme.plixButtonScale
import tv.plix.ui.theme.plixButtonShape

@Composable
fun MovieVersionSection(
    versions: List<MediaVersionDto>,
    selectedVersionId: String?,
    defaultVersionId: String?,
    onVersionSelect: (MediaVersionDto) -> Unit,
    modifier: Modifier = Modifier,
) {
    if (!shouldShowMovieVersionPicker(versions)) {
        return
    }
    Column(
        modifier = modifier,
        verticalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceSm.dp),
    ) {
        Text(text = "Versions", style = MaterialTheme.typography.titleMedium)
        versions.forEach { version ->
            val isSelected = version.id == selectedVersionId
            Button(
                onClick = { onVersionSelect(version) },
                modifier =
                    Modifier.semantics {
                        selected = isSelected
                    },
                colors =
                    if (isSelected) {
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
                Column(verticalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceXs.dp)) {
                    Text(
                        text =
                            formatMovieVersionRowLabel(
                                version = version,
                                isDefault = version.id == defaultVersionId,
                            ),
                        style = MaterialTheme.typography.bodyLarge,
                    )
                    if (version.fileName.isNotBlank()) {
                        Text(
                            text = version.fileName,
                            style = MaterialTheme.typography.bodyMedium,
                            modifier = Modifier.padding(top = PlixDesignTokens.SpaceXs.dp),
                        )
                    }
                }
            }
        }
    }
}
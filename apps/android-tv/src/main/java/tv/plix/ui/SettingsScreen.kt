package tv.plix.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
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
fun SettingsScreen(
    content: SettingsContent,
    category: SettingsCategory,
    onCategory: (SettingsCategory) -> Unit,
    onUnpair: () -> Unit,
    unpairBusy: Boolean,
    unpairServerError: Boolean,
    onForgetOnThisTv: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Row(
        modifier = modifier.fillMaxSize(),
        horizontalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceLg.dp),
    ) {
        Column(
            modifier = Modifier.width(220.dp).fillMaxHeight(),
            verticalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceSm.dp),
        ) {
            Text(text = "Settings", style = MaterialTheme.typography.headlineMedium)
            SettingsCategory.entries.forEach { item ->
                val active = item == category
                Button(
                    onClick = { onCategory(item) },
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
                    Text(categoryLabel(item))
                }
            }
        }
        Column(
            modifier = Modifier.weight(1f),
            verticalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceMd.dp),
        ) {
            when (category) {
                SettingsCategory.Server -> {
                    SettingsRow(label = "Server", value = content.serverHeadline)
                    SettingsRow(label = "Address", value = content.serverAddress)
                    SettingsRow(
                        label = "This TV",
                        value = "${content.thisTvName} · ${content.thisTvKind}",
                    )
                    SettingsRow(label = "Token", value = content.tokenStatus)
                    Text(
                        text =
                            "Unpair this TV: Removes this TV from ${content.serverName} and deletes its saved token",
                        style = MaterialTheme.typography.bodyMedium,
                        color = Color(0xFFF87171),
                    )
                    Button(
                        onClick = onUnpair,
                        enabled = !unpairBusy,
                        scale = plixButtonScale(),
                        shape = plixButtonShape(),
                        border = plixButtonBorder(),
                        glow = plixButtonGlow(),
                    ) {
                        Text(if (unpairBusy) "Unpairing…" else "Unpair this TV")
                    }
                    if (unpairServerError) {
                        Text(
                            text = "Could not reach the server.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = Color(0xFFF87171),
                        )
                        Button(
                            onClick = onForgetOnThisTv,
                            enabled = !unpairBusy,
                            scale = plixButtonScale(),
                            shape = plixButtonShape(),
                            border = plixButtonBorder(),
                            glow = plixButtonGlow(),
                        ) {
                            Text("Forget on this TV")
                        }
                    }
                }
                SettingsCategory.Playback -> {
                    Text(
                        text = "Playback preferences are not available yet.",
                        style = MaterialTheme.typography.bodyLarge,
                    )
                }
                SettingsCategory.Devices -> {
                    Text(
                        text = "Paired phones can send video here with Play on TV.",
                        style = MaterialTheme.typography.bodyLarge,
                    )
                }
                SettingsCategory.About -> {
                    SettingsRow(
                        label = "Version",
                        value = "${content.appVersion} · API ${content.apiVersion}",
                    )
                }
            }
        }
    }
}

@Composable
private fun SettingsRow(
    label: String,
    value: String,
) {
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(text = label, style = MaterialTheme.typography.labelMedium, color = Color(0xFF9CA3AF))
        Text(text = value, style = MaterialTheme.typography.bodyLarge)
    }
}

private fun categoryLabel(category: SettingsCategory): String =
    when (category) {
        SettingsCategory.Server -> "Server"
        SettingsCategory.Playback -> "Playback"
        SettingsCategory.Devices -> "Devices"
        SettingsCategory.About -> "About"
    }
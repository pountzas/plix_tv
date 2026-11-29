package tv.plix.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.tv.material3.Button
import androidx.tv.material3.MaterialTheme
import androidx.tv.material3.Text
import tv.plix.playback.PlaybackFailureDescription
import tv.plix.playback.StateScreenAction
import tv.plix.ui.theme.PlixDesignTokens
import tv.plix.ui.theme.TvScreen
import tv.plix.ui.theme.plixButtonBorder
import tv.plix.ui.theme.plixButtonGlow
import tv.plix.ui.theme.plixButtonScale
import tv.plix.ui.theme.plixButtonShape

@Composable
fun StateScreen(
    description: PlaybackFailureDescription,
    onPrimaryAction: () -> Unit,
    onSecondaryAction: (() -> Unit)? = null,
    modifier: Modifier = Modifier,
) {
    val primaryFocus = remember { FocusRequester() }
    LaunchedEffect(description) {
        primaryFocus.requestFocus()
    }
    BackHandler(enabled = description.primaryAction == StateScreenAction.Back) {
        onPrimaryAction()
    }
    TvScreen(modifier = modifier) {
        Column(
            modifier =
                Modifier
                    .fillMaxSize()
                    .padding(horizontal = PlixDesignTokens.SpaceXl.dp),
            verticalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceMd.dp, Alignment.CenterVertically),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Text(
                text = description.icon,
                style = MaterialTheme.typography.displaySmall,
                textAlign = TextAlign.Center,
            )
            Text(
                text = description.title,
                style = MaterialTheme.typography.headlineMedium,
                textAlign = TextAlign.Center,
            )
            Text(
                text = description.body,
                style = MaterialTheme.typography.bodyLarge,
                textAlign = TextAlign.Center,
            )
            Button(
                onClick = onPrimaryAction,
                modifier = Modifier.focusRequester(primaryFocus),
                scale = plixButtonScale(),
                shape = plixButtonShape(),
                border = plixButtonBorder(),
                glow = plixButtonGlow(),
            ) {
                Text(description.primaryActionLabel)
            }
            if (description.showRePairSecondary && onSecondaryAction != null) {
                Button(
                    onClick = onSecondaryAction,
                    scale = plixButtonScale(),
                    shape = plixButtonShape(),
                    border = plixButtonBorder(),
                    glow = plixButtonGlow(),
                ) {
                    Text("Re-pair")
                }
            }
        }
    }
}
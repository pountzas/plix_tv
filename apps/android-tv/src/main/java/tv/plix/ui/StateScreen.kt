package tv.plix.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.widthIn
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.unit.dp
import androidx.tv.material3.Button
import androidx.tv.material3.MaterialTheme
import androidx.tv.material3.Text
import tv.plix.playback.TvStateAction
import tv.plix.playback.TvStateContent
import tv.plix.playback.TvStateKind
import tv.plix.ui.theme.PlixDesignTokens
import tv.plix.ui.theme.TvScreen
import tv.plix.ui.theme.plixButtonBorder
import tv.plix.ui.theme.plixButtonGlow
import tv.plix.ui.theme.plixButtonScale
import tv.plix.ui.theme.plixButtonShape

@Composable
fun StateScreen(
    content: TvStateContent,
    onPrimary: () -> Unit,
    onSecondary: () -> Unit,
    modifier: Modifier = Modifier,
    wrapInTvScreen: Boolean = true,
) {
    val primaryFocus = remember { FocusRequester() }
    LaunchedEffect(content) {
        primaryFocus.requestFocus()
    }

    val dismissViaBack =
        content.primaryAction == TvStateAction.Back || content.primaryAction == TvStateAction.Ok
    BackHandler(enabled = dismissViaBack) {
        onPrimary()
    }

    val body: @Composable () -> Unit = {
        Column(
            modifier =
                Modifier
                    .fillMaxSize()
                    .widthIn(max = 560.dp),
            verticalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceLg.dp),
            horizontalAlignment = Alignment.Start,
        ) {
            Text(
                text = stateGlyph(content.kind),
                style = MaterialTheme.typography.displaySmall,
            )
            Text(text = content.title, style = MaterialTheme.typography.headlineMedium)
            Text(text = content.body, style = MaterialTheme.typography.bodyLarge)
            Column(verticalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceMd.dp)) {
                Button(
                    onClick = onPrimary,
                    modifier = Modifier.focusRequester(primaryFocus),
                    scale = plixButtonScale(),
                    shape = plixButtonShape(),
                    border = plixButtonBorder(),
                    glow = plixButtonGlow(),
                ) {
                    Text(actionLabel(content.primaryAction))
                }
                val secondary = content.secondaryAction
                if (secondary != null) {
                    Button(
                        onClick = onSecondary,
                        scale = plixButtonScale(),
                        shape = plixButtonShape(),
                        border = plixButtonBorder(),
                        glow = plixButtonGlow(),
                    ) {
                        Text(actionLabel(secondary))
                    }
                }
            }
        }
    }
    if (wrapInTvScreen) {
        TvScreen(modifier = modifier.fillMaxSize(), content = { body() })
    } else {
        body()
    }
}

private fun stateGlyph(kind: TvStateKind): String =
    when (kind) {
        TvStateKind.FileMissingOnPc -> "!"
        TvStateKind.NeedsConversion -> "▶"
        TvStateKind.ServerUnreachable -> "◎"
        TvStateKind.Generic -> "?"
    }

private fun actionLabel(action: TvStateAction): String =
    when (action) {
        TvStateAction.Back -> "Back"
        TvStateAction.Ok -> "OK"
        TvStateAction.Retry -> "Retry"
        TvStateAction.RePair -> "Re-pair"
    }
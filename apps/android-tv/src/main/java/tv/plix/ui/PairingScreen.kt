package tv.plix.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.unit.dp
import androidx.tv.material3.Button
import androidx.tv.material3.MaterialTheme
import androidx.tv.material3.Text
import tv.plix.ui.theme.PlixDesignTokens
import tv.plix.ui.theme.TvScreen
import tv.plix.ui.theme.plixButtonBorder
import tv.plix.ui.theme.plixButtonGlow
import tv.plix.ui.theme.plixButtonScale
import tv.plix.ui.theme.plixButtonShape

@Composable
fun PairingScreen(
    serverUrl: String,
    onServerUrlChange: (String) -> Unit,
    pin: String,
    onPinChange: (String) -> Unit,
    onSubmit: () -> Unit,
    error: String?,
    busy: Boolean,
    modifier: Modifier = Modifier,
) {
    val focusRequester = remember { FocusRequester() }
    LaunchedEffect(Unit) {
        focusRequester.requestFocus()
    }

    TvScreen(modifier = modifier) {
        Column(
            modifier = Modifier.fillMaxSize(),
            verticalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceXl.dp, Alignment.CenterVertically),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Text(text = "Plix TV", style = MaterialTheme.typography.displaySmall)
            Text(
                text = "Enter the server URL and the 6-digit PIN from the desktop app",
                style = MaterialTheme.typography.bodyLarge,
            )
            BasicTextField(
                value = serverUrl,
                onValueChange = onServerUrlChange,
                singleLine = true,
                cursorBrush = SolidColor(MaterialTheme.colorScheme.onSurface),
                textStyle =
                    MaterialTheme.typography.bodyLarge.copy(
                        color = MaterialTheme.colorScheme.onSurface,
                    ),
                modifier = Modifier.width(480.dp),
                decorationBox = { inner ->
                    Column {
                        Text(text = "Server URL", style = MaterialTheme.typography.labelLarge)
                        inner()
                    }
                },
            )
            BasicTextField(
                value = pin,
                onValueChange = { value ->
                    onPinChange(value.filter { it.isDigit() }.take(6))
                },
                singleLine = true,
                cursorBrush = SolidColor(MaterialTheme.colorScheme.onSurface),
                textStyle = MaterialTheme.typography.headlineMedium.copy(
                    color = MaterialTheme.colorScheme.onSurface,
                ),
                modifier =
                    Modifier
                        .width(240.dp)
                        .focusRequester(focusRequester),
                decorationBox = { inner ->
                    Column {
                        Text(text = "PIN", style = MaterialTheme.typography.labelLarge)
                        inner()
                    }
                },
            )
            Button(
                onClick = onSubmit,
                enabled = !busy && pin.length == 6 && serverUrl.isNotBlank(),
                scale = plixButtonScale(),
                shape = plixButtonShape(),
                border = plixButtonBorder(),
                glow = plixButtonGlow(),
            ) {
                Text(if (busy) "Pairing…" else "Pair")
            }
            if (error != null) {
                Text(text = error, style = MaterialTheme.typography.bodyMedium)
            }
        }
    }
}

package tv.plix.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.width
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

private val pinKeyWidth = 104.dp

@Composable
fun PinPad(
    onDigit: (Char) -> Unit,
    onBackspace: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Column(
        modifier = modifier,
        verticalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceSm.dp),
    ) {
        PinPadRow(keys = "123", onDigit = onDigit)
        PinPadRow(keys = "456", onDigit = onDigit)
        PinPadRow(keys = "789", onDigit = onDigit)
        Row(horizontalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceSm.dp)) {
            PinKey(label = "⌫", onClick = onBackspace)
            PinKey(label = "0", onClick = { onDigit('0') })
        }
    }
}

@Composable
private fun PinPadRow(
    keys: String,
    onDigit: (Char) -> Unit,
) {
    Row(horizontalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceSm.dp)) {
        keys.forEach { digit ->
            PinKey(label = digit.toString(), onClick = { onDigit(digit) })
        }
    }
}

@Composable
private fun PinKey(
    label: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Button(
        onClick = onClick,
        modifier = modifier.width(pinKeyWidth),
        scale = plixButtonScale(),
        shape = plixButtonShape(),
        border = plixButtonBorder(),
        glow = plixButtonGlow(),
    ) {
        Text(text = label)
    }
}
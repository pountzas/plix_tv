package tv.plix.ui.theme

import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.ui.unit.dp

/**
 * TV safe area (96 px / 54 px at 1920×1080 → 48 / 27 dp at 2× density).
 */
object PlixSafeInsets {
    const val horizontalDp = 48
    const val verticalDp = 27

    fun contentPadding(): PaddingValues =
        PaddingValues(
            horizontal = horizontalDp.dp,
            vertical = verticalDp.dp,
        )
}
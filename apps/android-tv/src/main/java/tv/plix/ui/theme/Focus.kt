package tv.plix.ui.theme

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.tv.material3.Border
import androidx.tv.material3.ButtonDefaults
import androidx.tv.material3.CardDefaults
import androidx.tv.material3.Glow

private val focusShape = RoundedCornerShape(PlixFocusSpec.containerCornerRadiusDp.dp)

@Composable
fun plixCardShape() = CardDefaults.shape(shape = focusShape)

@Composable
fun plixButtonShape() = ButtonDefaults.shape(shape = focusShape)

@Composable
fun plixCardScale() =
    CardDefaults.scale(
        focusedScale = PlixFocusSpec.focusedScale,
    )

@Composable
fun plixCardBorder() =
    CardDefaults.border(
        focusedBorder =
            Border(
                border =
                    BorderStroke(
                        width = PlixFocusSpec.ringWidthDp.dp,
                        color = Color(PlixFocusSpec.ringColor),
                    ),
                shape = focusShape,
                inset = 0.dp,
            ),
    )

@Composable
fun plixCardGlow() =
    CardDefaults.glow(
        focusedGlow =
            Glow(
                elevationColor = Color(PlixFocusSpec.ringColor),
                elevation = PlixFocusSpec.glowElevationDp.dp,
            ),
    )

@Composable
fun plixButtonScale() =
    ButtonDefaults.scale(
        focusedScale = PlixFocusSpec.focusedScale,
    )

@Composable
fun plixButtonBorder() =
    ButtonDefaults.border(
        focusedBorder =
            Border(
                border =
                    BorderStroke(
                        width = PlixFocusSpec.ringWidthDp.dp,
                        color = Color(PlixFocusSpec.ringColor),
                    ),
                shape = focusShape,
                inset = 0.dp,
            ),
    )

@Composable
fun plixButtonGlow() =
    ButtonDefaults.glow(
        focusedGlow =
            Glow(
                elevationColor = Color(PlixFocusSpec.ringColor),
                elevation = PlixFocusSpec.glowElevationDp.dp,
            ),
    )
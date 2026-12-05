package tv.plix.ui.theme

import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.tv.material3.MaterialTheme
import androidx.tv.material3.Typography
import androidx.tv.material3.darkColorScheme
import tv.plix.R

private fun plixColor(value: Long): Color = Color(value)

private val interFamily =
    FontFamily(
        Font(R.font.inter_regular, FontWeight.Normal),
        Font(R.font.inter_medium, FontWeight.Medium),
    )

private val robotoMonoFamily =
    FontFamily(
        Font(R.font.roboto_mono_regular, FontWeight.Normal),
    )

@Composable
fun PlixTvTheme(content: @Composable () -> Unit) {
    val colors =
        darkColorScheme(
            primary = plixColor(PlixDesignTokens.Accent),
            onPrimary = plixColor(PlixDesignTokens.Background),
            primaryContainer = plixColor(PlixDesignTokens.AccentStrong),
            onPrimaryContainer = plixColor(PlixDesignTokens.TextPrimary),
            secondary = plixColor(PlixDesignTokens.AccentStrong),
            onSecondary = plixColor(PlixDesignTokens.TextPrimary),
            background = plixColor(PlixDesignTokens.Background),
            onBackground = plixColor(PlixDesignTokens.TextPrimary),
            surface = plixColor(PlixDesignTokens.Surface),
            onSurface = plixColor(PlixDesignTokens.TextPrimary),
            surfaceVariant = plixColor(PlixDesignTokens.SurfaceRaised),
            onSurfaceVariant = plixColor(PlixDesignTokens.TextSecondary),
            border = plixColor(PlixDesignTokens.Border),
            error = plixColor(PlixDesignTokens.Danger),
            onError = plixColor(PlixDesignTokens.TextPrimary),
        )
    val typography =
        Typography(
            displaySmall =
                TextStyle(
                    fontFamily = interFamily,
                    fontWeight = FontWeight.Medium,
                    fontSize = 36.sp,
                    lineHeight = 44.sp,
                ),
            headlineMedium =
                TextStyle(
                    fontFamily = interFamily,
                    fontWeight = FontWeight.Medium,
                    fontSize = 28.sp,
                    lineHeight = 36.sp,
                ),
            headlineSmall =
                TextStyle(
                    fontFamily = interFamily,
                    fontWeight = FontWeight.Medium,
                    fontSize = 24.sp,
                    lineHeight = 32.sp,
                ),
            bodyLarge =
                TextStyle(
                    fontFamily = interFamily,
                    fontWeight = FontWeight.Normal,
                    fontSize = 18.sp,
                    lineHeight = 28.sp,
                    color = plixColor(PlixDesignTokens.TextPrimary),
                ),
            bodyMedium =
                TextStyle(
                    fontFamily = interFamily,
                    fontWeight = FontWeight.Normal,
                    fontSize = 16.sp,
                    lineHeight = 24.sp,
                    color = plixColor(PlixDesignTokens.TextSecondary),
                ),
            labelLarge =
                TextStyle(
                    fontFamily = interFamily,
                    fontWeight = FontWeight.Medium,
                    fontSize = 14.sp,
                    lineHeight = 20.sp,
                    color = plixColor(PlixDesignTokens.TextSecondary),
                ),
            labelSmall =
                TextStyle(
                    fontFamily = robotoMonoFamily,
                    fontWeight = FontWeight.Normal,
                    fontSize = 14.sp,
                    lineHeight = 20.sp,
                    color = plixColor(PlixDesignTokens.TextMuted),
                ),
        )
    MaterialTheme(
        colorScheme = colors,
        typography = typography,
        content = content,
    )
}
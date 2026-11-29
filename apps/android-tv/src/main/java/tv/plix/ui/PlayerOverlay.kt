package tv.plix.ui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.tv.material3.Button
import androidx.tv.material3.ButtonDefaults
import androidx.tv.material3.MaterialTheme
import androidx.tv.material3.Text
import tv.plix.ui.theme.PlixDesignTokens
import tv.plix.ui.theme.PlixSafeInsets
import tv.plix.ui.theme.plixButtonBorder
import tv.plix.ui.theme.plixButtonGlow
import tv.plix.ui.theme.plixButtonScale
import tv.plix.ui.theme.plixButtonShape

@Composable
fun PlayerOverlay(
    visible: Boolean,
    header: String,
    positionMs: Long,
    durationMs: Long,
    isPlaying: Boolean,
    audioLabel: String? = null,
    subtitleLabel: String? = null,
    nextEpisodeLabel: String? = null,
    errorMessage: String? = null,
    overlayFocus: PlayerOverlayFocus = PlayerOverlayFocus.Transport,
    onAudioClick: (() -> Unit)? = null,
    onSubtitlesClick: (() -> Unit)? = null,
    onNextEpisodeClick: (() -> Unit)? = null,
    modifier: Modifier = Modifier,
) {
    AnimatedVisibility(
        visible = visible,
        enter = fadeIn(),
        exit = fadeOut(),
        modifier = modifier.fillMaxSize(),
    ) {
        Box(
            modifier =
                Modifier
                    .fillMaxSize()
                    .background(Color(0x99000000)),
        ) {
            Column(
                modifier =
                    Modifier
                        .fillMaxSize()
                        .padding(PlixSafeInsets.contentPadding())
                        .padding(top = PlixDesignTokens.Space2xl.dp),
                verticalArrangement = Arrangement.SpaceBetween,
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceSm.dp)) {
                    if (header.isNotBlank()) {
                        Text(
                            text = header,
                            style = MaterialTheme.typography.titleMedium,
                            color = Color(PlixDesignTokens.TextPrimary),
                        )
                    }
                    if (!errorMessage.isNullOrBlank()) {
                        Text(
                            text = errorMessage,
                            style = MaterialTheme.typography.bodyMedium,
                            color = Color(PlixDesignTokens.AccentStrong),
                        )
                    }
                }
                Column(
                    modifier = Modifier.fillMaxWidth(),
                    verticalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceMd.dp),
                ) {
                    val progressLabel =
                        if (durationMs > 0L) {
                            "${formatPlayerTimestamp(positionMs)} / ${formatPlayerTimestamp(durationMs)}"
                        } else {
                            formatPlayerTimestamp(positionMs)
                        }
                    Text(
                        text = progressLabel,
                        style = MaterialTheme.typography.bodyMedium,
                        color = Color(PlixDesignTokens.TextSecondary),
                    )
                    PlayerScrubber(
                        positionMs = positionMs,
                        durationMs = durationMs,
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Row(
                        horizontalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceXl.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            text = "⟲ 10s",
                            style = MaterialTheme.typography.labelLarge,
                            color = Color(PlixDesignTokens.TextPrimary),
                        )
                        Text(
                            text = if (isPlaying) "Pause" else "Play",
                            style = MaterialTheme.typography.labelLarge,
                            color = Color(PlixDesignTokens.Accent),
                        )
                        Text(
                            text = "10s ⟳",
                            style = MaterialTheme.typography.labelLarge,
                            color = Color(PlixDesignTokens.TextPrimary),
                        )
                    }
                    Row(
                        horizontalArrangement = Arrangement.spacedBy(PlixDesignTokens.SpaceMd.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        if (!audioLabel.isNullOrBlank() && onAudioClick != null) {
                            PlayerOverlayTrackButton(
                                label = audioLabel,
                                selected = overlayFocus == PlayerOverlayFocus.Audio,
                                onClick = onAudioClick,
                            )
                        }
                        if (!subtitleLabel.isNullOrBlank() && onSubtitlesClick != null) {
                            PlayerOverlayTrackButton(
                                label = subtitleLabel,
                                selected = overlayFocus == PlayerOverlayFocus.Subtitles,
                                onClick = onSubtitlesClick,
                            )
                        }
                        if (!nextEpisodeLabel.isNullOrBlank() && onNextEpisodeClick != null) {
                            PlayerOverlayTrackButton(
                                label = nextEpisodeLabel,
                                selected = overlayFocus == PlayerOverlayFocus.NextEpisode,
                                onClick = onNextEpisodeClick,
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun PlayerOverlayTrackButton(
    label: String,
    selected: Boolean,
    onClick: () -> Unit,
) {
    Button(
        onClick = onClick,
        scale = plixButtonScale(),
        shape = plixButtonShape(),
        border = plixButtonBorder(),
        glow = if (selected) plixButtonGlow() else ButtonDefaults.glow(),
        modifier = Modifier.height(40.dp),
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.labelLarge,
            color =
                if (selected) {
                    Color(PlixDesignTokens.AccentStrong)
                } else {
                    Color(PlixDesignTokens.TextSecondary)
                },
        )
    }
}

@Composable
private fun PlayerScrubber(
    positionMs: Long,
    durationMs: Long,
    modifier: Modifier = Modifier,
) {
    val fraction =
        if (durationMs > 0L) {
            (positionMs.toFloat() / durationMs.toFloat()).coerceIn(0f, 1f)
        } else {
            0f
        }
    Box(
        modifier =
            modifier
                .height(6.dp)
                .background(
                    color = Color(PlixDesignTokens.SurfaceRaised),
                    shape = RoundedCornerShape(PlixDesignTokens.RadiusSm.dp),
                ),
    ) {
        Box(
            modifier =
                Modifier
                    .fillMaxWidth(fraction)
                    .height(6.dp)
                    .background(
                        color = Color(PlixDesignTokens.AccentStrong),
                        shape = RoundedCornerShape(PlixDesignTokens.RadiusSm.dp),
                    ),
        )
    }
}
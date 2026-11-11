package tv.plix.ui

import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.media3.common.Player
import androidx.media3.ui.compose.PlayerSurface

/**
 * Compose for TV playback via Media3 [PlayerSurface].
 *
 * Docs:
 * - https://developer.android.com/media/media3/ui/androidtv
 * - https://developer.android.com/media/media3/ui/surface
 */
@Composable
fun PlayerScreen(
    player: Player,
    modifier: Modifier = Modifier,
) {
    PlayerSurface(
        player = player,
        modifier = modifier.fillMaxSize(),
    )
}

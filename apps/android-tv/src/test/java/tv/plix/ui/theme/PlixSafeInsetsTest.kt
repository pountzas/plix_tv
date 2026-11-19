package tv.plix.ui.theme

import kotlin.test.Test
import kotlin.test.assertEquals

class PlixSafeInsetsTest {
    @Test
    fun safeArea_matchesOverscanGuidanceAt1080p() {
        assertEquals(48, PlixSafeInsets.horizontalDp)
        assertEquals(27, PlixSafeInsets.verticalDp)
    }

    @Test
    fun lazyRowContentPadding_leavesRoomForFocusedScaleAndGlow() {
        assertEquals(PlixDesignTokens.SpaceLg, PlixSafeInsets.lazyRowHorizontalContentPaddingDp)
    }
}
package tv.plix.ui.theme

import kotlin.test.Test
import kotlin.test.assertEquals

class PlixFocusSpecTest {
    @Test
    fun focusRing_matchesPaperPurpleAtFourPhysicalPixels() {
        assertEquals(0xFFC084FCL, PlixFocusSpec.ringColor)
        assertEquals(2f, PlixFocusSpec.ringWidthDp)
    }

    @Test
    fun focusScale_isSlightNotDefaultTvJump() {
        assertEquals(1.05f, PlixFocusSpec.focusedScale)
        assertEquals(16f, PlixFocusSpec.glowElevationDp)
    }

    @Test
    fun focusShape_matchesDesignTokensRadiusMd() {
        assertEquals(PlixDesignTokens.RadiusMd, PlixFocusSpec.containerCornerRadiusDp)
    }
}
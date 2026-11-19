package tv.plix.ui.theme

import kotlin.test.Test
import kotlin.test.assertEquals

class PlixDesignTokensTest {
    @Test
    fun colors_matchPaperDesignSystem() {
        assertEquals(0xFF0E0F13, PlixDesignTokens.Background)
        assertEquals(0xFF17181F, PlixDesignTokens.Surface)
        assertEquals(0xFF1F2029, PlixDesignTokens.SurfaceRaised)
        assertEquals(0xFF2E303A, PlixDesignTokens.Border)
        assertEquals(0xFFF3F4F6, PlixDesignTokens.TextPrimary)
        assertEquals(0xFF9CA3AF, PlixDesignTokens.TextSecondary)
        assertEquals(0xFF6B7280, PlixDesignTokens.TextMuted)
        assertEquals(0xFFC084FC, PlixDesignTokens.Accent)
        assertEquals(0xFFA855F7, PlixDesignTokens.AccentStrong)
        assertEquals(0xFFF87171, PlixDesignTokens.Danger)
        assertEquals(0xFF4ADE80, PlixDesignTokens.Success)
    }

    @Test
    fun spacing_matchesDesignScale() {
        assertEquals(4, PlixDesignTokens.SpaceXs)
        assertEquals(8, PlixDesignTokens.SpaceSm)
        assertEquals(12, PlixDesignTokens.SpaceMd)
        assertEquals(16, PlixDesignTokens.SpaceLg)
        assertEquals(24, PlixDesignTokens.SpaceXl)
        assertEquals(32, PlixDesignTokens.Space2xl)
    }
}
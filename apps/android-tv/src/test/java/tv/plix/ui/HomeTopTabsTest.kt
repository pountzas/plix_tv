package tv.plix.ui

import androidx.compose.ui.unit.dp
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class HomeTopTabsTest {
    @Test
    fun settingsTabLabel_isSettings() {
        assertEquals("Settings", homeTopTabLabel(HomeTab.Settings, greekFreeTvTabLabel = "Greek free TV"))
    }

    @Test
    fun settingsGearImageVector_matchesPaperFrame() {
        assertEquals(PAPER_SETTINGS_GEAR_OUTLINE_PATH, SETTINGS_GEAR_OUTLINE_PATH)
        val vector = settingsGearImageVector()
        assertEquals("SettingsGear", vector.name)
        assertEquals(24.dp, vector.defaultWidth)
        assertEquals(24.dp, vector.defaultHeight)
        assertEquals(24f, vector.viewportWidth)
        assertEquals(24f, vector.viewportHeight)
        assertEquals(2, settingsGearVectorPathCount(vector))
    }

    @Test
    fun settingsGearImageVector_outlineMatchesParser() {
        assertTrue(settingsGearOutlineParsedNodeCount() >= 1)
    }
}
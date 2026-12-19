package tv.plix.ui

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class HomeTopTabsTest {
    @Test
    fun settingsTabLabel_isSettings() {
        assertEquals("Settings", homeTopTabLabel(HomeTab.Settings))
    }

    @Test
    fun settingsGearPath_matchesPaperFrame() {
        assertTrue(SETTINGS_GEAR_OUTLINE_PATH.startsWith("M12.22"))
    }
}
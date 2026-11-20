package tv.plix.ui

import kotlin.test.Test
import kotlin.test.assertEquals

class HomeTabTest {
    @Test
    fun homeTabs_includeSettings() {
        assertEquals(listOf(HomeTab.Library, HomeTab.Settings), HomeTab.entries)
    }
}
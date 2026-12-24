package tv.plix.ui

import kotlin.test.Test
import kotlin.test.assertEquals

class HomeTabTest {
    @Test
    fun homeTabs_includeSettings() {
        assertEquals(
            listOf(
                HomeTab.Home,
                HomeTab.Movies,
                HomeTab.TvShows,
                HomeTab.GreekFreeTv,
                HomeTab.Memories,
                HomeTab.Settings,
            ),
            HomeTab.entries,
        )
    }
}
package tv.plix.watch

import kotlin.test.Test
import kotlin.test.assertEquals

class WatchOnPreferencesTest {
  @Test
  fun toggleSubscribedProviderId_sortsAddedIds() {
    val toggled = toggleSubscribedProviderId(setOf(119), 8)
    assertEquals(setOf(8, 119), toggled)
  }

  @Test
  fun defaultWatchOnPreferences_showAllOffAndRegionGr() {
    val prefs = WatchOnPreferences()
    assertEquals("GR", prefs.region)
    assertEquals(emptySet<Int>(), prefs.subscribedProviderIds)
    kotlin.test.assertFalse(prefs.showAllServices)
  }
}
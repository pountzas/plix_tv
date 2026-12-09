package tv.plix.watch

import kotlin.test.Test
import kotlin.test.assertEquals

class SettingsWatchRegionsTest {
  @Test
  fun filterWatchRegions_findsGreeceByCodeOrName() {
    assertEquals(listOf("GR"), filterWatchRegions("GR").map { it.code })
    assertEquals(listOf("GR"), filterWatchRegions("greece").map { it.code })
  }

  @Test
  fun filterWatchRegions_returnsEveryRegionWhenSearchEmpty() {
    assertEquals(SETTINGS_WATCH_REGIONS.size, filterWatchRegions("").size)
  }

  @Test
  fun watchRegionDisplayName_resolvesGrToGreece() {
    assertEquals("Greece", watchRegionDisplayName("GR"))
  }
}
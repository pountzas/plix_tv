package tv.plix.watch

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class WatchHandoffStatusTest {
  @Test
  fun searchHintStatusIsNotAnError() {
    val status = watchHandoffStatusForSearchHint("Heat (1995)")
    assertEquals("Search for Heat (1995) in the app.", status.message)
    assertFalse(status.isError)
  }

  @Test
  fun failedOpenStatusIsAnError() {
    val status = watchHandoffStatusForFailedOpen("Netflix")
    assertEquals("Couldn't open Netflix.", status.message)
    assertTrue(status.isError)
  }

  @Test
  fun notInstalledStatusIsAnError() {
    val status = watchHandoffStatusForNotInstalled("Disney+")
    assertTrue(status.isError)
  }
}
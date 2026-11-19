package tv.plix.pairing

import kotlin.test.Test
import kotlin.test.assertEquals

class ServerDisplayTest {
  @Test
  fun hostFromServerUrl_extractsHost() {
    assertEquals("192.168.1.5", hostFromServerUrl("https://192.168.1.5:32400"))
    assertEquals("nikos-pc", hostFromServerUrl("http://nikos-pc:8080/"))
  }

  @Test
  fun serverCardLabel_prefersDiscoveredName() {
    assertEquals(
      "NIKOS-PC",
      serverCardLabel("https://192.168.1.5:32400", discoveredName = "NIKOS-PC"),
    )
  }

  @Test
  fun serverCardLabel_fallsBackToHost() {
    assertEquals(
      "192.168.1.5",
      serverCardLabel("https://192.168.1.5:32400", discoveredName = null),
    )
  }
}
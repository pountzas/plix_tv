package tv.plix.watch

import kotlin.test.Test
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class WatchProviderCatalogTest {
  @Test
  fun isGreekOperator_falseForAppleTvPlusWithVerificationNote() {
    val catalog = catalogFixture()
    assertFalse(catalog.isGreekOperator("Apple TV+"))
  }

  @Test
  fun isGreekOperator_trueForPendingCosmoteTv() {
    val catalog = catalogFixture()
    assertTrue(catalog.isGreekOperator("Cosmote TV"))
  }

  private fun catalogFixture(): WatchProviderCatalog =
    WatchProviderCatalog.parse(
      """
      {
        "schemaVersion": 1,
        "providers": {
          "350": {
            "name": "Apple TV+",
            "packages": { "tv": "com.apple.atve.androidtv.appletv" },
            "homepage": "https://tv.apple.com/",
            "launchOnly": true,
            "packageVerificationNote": "Phone package name is unverified"
          }
        },
        "pendingProviders": [
          {
            "name": "Cosmote TV",
            "packages": { "tv": "com.cosmote.cosmotetv.android" },
            "homepage": "https://www.cosmote.gr/",
            "launchOnly": true
          }
        ]
      }
      """.trimIndent(),
    )
}
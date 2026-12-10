package tv.plix.watch

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import tv.plix.api.WatchProviderDto

class SettingsWatchProviderOptionsTest {
  @Test
  fun mergeSettingsProviderOptions_unionsServerWithFallback() {
    val cosmote =
      WatchProviderDto(
        providerId = 531,
        name = "Cosmote TV",
        monetization = "flatrate",
        displayPriority = 1,
        logoUrl = null,
      )
    val catalog = catalogFixture()
    val merged =
      mergeSettingsProviderOptions(
        fromServer = listOf(cosmote),
        catalog = catalog,
      )
    assertEquals(listOf(8, 531, 1904), merged.map { it.providerId }.sorted())
  }

  @Test
  fun fallbackSettingsProviderOptions_includesMapAndGreekTmdbIds() {
    val catalog = catalogFixture()
    val ids = fallbackSettingsProviderOptions(catalog).map { it.providerId }.toSet()
    assertTrue(ids.contains(8))
    assertTrue(ids.contains(531))
    assertTrue(ids.contains(1904))
  }

  @Test
  fun isPaidSubscriptionProvider_trueForCosmoteOnly() {
    assertTrue(isPaidSubscriptionProvider(531))
    kotlin.test.assertFalse(isPaidSubscriptionProvider(8))
  }

  @Test
  fun toggleSubscribedProviderId_addsAndRemoves() {
    assertEquals(setOf(8), toggleSubscribedProviderId(emptySet(), 8))
    assertEquals(setOf(119), toggleSubscribedProviderId(setOf(8, 119), 8))
  }

  private fun catalogFixture(): WatchProviderCatalog =
    WatchProviderCatalog.parse(
      """
      {
        "schemaVersion": 1,
        "providers": {
          "8": {
            "name": "Netflix",
            "packages": { "tv": "com.netflix.ninja" },
            "homepage": "https://www.netflix.com"
          }
        },
        "pendingProviders": []
      }
      """.trimIndent(),
    )
}
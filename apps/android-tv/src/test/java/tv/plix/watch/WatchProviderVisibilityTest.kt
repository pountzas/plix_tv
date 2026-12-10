package tv.plix.watch

import kotlin.test.Test
import kotlin.test.assertEquals
import tv.plix.api.WatchProviderDto

class WatchProviderVisibilityTest {
  @Test
  fun cosmotePass_hidesUntickedProvidersWhenShowAllOff() {
    val providers =
      listOf(
        netflix,
        prime,
        max,
        cosmote,
        ertflix,
      )
  val prefs =
      WatchOnPreferences(
        region = "GR",
        subscribedProviderIds = setOf(ERTFLIX_ID),
        showAllServices = false,
      )

    val split = splitWatchProvidersForDisplay(providers, prefs)

    assertEquals(listOf(ertflix), split.visible)
    assertEquals(
      listOf("Netflix", "Amazon Prime Video", "Max", "Cosmote TV"),
      split.hiddenForNote.map { it.name },
    )
  }

  @Test
  fun showsFullListWhenNoTicksYet() {
    val providers = listOf(netflix, prime)
    val prefs = WatchOnPreferences(region = "GR")

    val split = splitWatchProvidersForDisplay(providers, prefs)

    assertEquals(listOf(netflix, prime), split.visible)
    assertEquals(emptyList(), split.hiddenForNote)
  }

  @Test
  fun tickedProvidersSortFirstWhenShowAllOn() {
    val providers = listOf(prime, netflix)
    val prefs =
      WatchOnPreferences(
        region = "GR",
        subscribedProviderIds = setOf(8),
        showAllServices = true,
      )

    val split = splitWatchProvidersForDisplay(providers, prefs)

    assertEquals(listOf(netflix, prime), split.visible)
    assertEquals(emptyList(), split.hiddenForNote)
  }

  companion object {
    private const val ERTFLIX_ID = 5_001
    private const val COSMOTE_ID = 5_002

    private val netflix =
      WatchProviderDto(
        providerId = 8,
        name = "Netflix",
        monetization = "flatrate",
        displayPriority = 1,
        logoUrl = "/images/watch-provider:8",
      )
    private val prime =
      WatchProviderDto(
        providerId = 119,
        name = "Amazon Prime Video",
        monetization = "flatrate",
        displayPriority = 2,
        logoUrl = "/images/watch-provider:119",
      )
    private val max =
      WatchProviderDto(
        providerId = 1899,
        name = "Max",
        monetization = "flatrate",
        displayPriority = 3,
        logoUrl = "/images/watch-provider:1899",
      )
    private val cosmote =
      WatchProviderDto(
        providerId = COSMOTE_ID,
        name = "Cosmote TV",
        monetization = "flatrate",
        displayPriority = 4,
        logoUrl = "/images/watch-provider:$COSMOTE_ID",
      )
    private val ertflix =
      WatchProviderDto(
        providerId = ERTFLIX_ID,
        name = "ERTFLIX",
        monetization = "free",
        displayPriority = 0,
        logoUrl = "/images/watch-provider:$ERTFLIX_ID",
      )
  }
}
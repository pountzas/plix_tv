package tv.plix.watch

import tv.plix.api.WatchProviderDto

data class WatchProviderDisplaySplit(
  val visible: List<WatchProviderDto>,
  val hiddenForNote: List<WatchProviderDto>,
)

fun splitWatchProvidersForDisplay(
  providers: List<WatchProviderDto>,
  preferences: WatchOnPreferences,
): WatchProviderDisplaySplit {
  val sorted =
    providers.sortedWith(
      compareByDescending<WatchProviderDto> { preferences.subscribedProviderIds.contains(it.providerId) }
        .thenBy { it.displayPriority },
    )
  val ticks = preferences.subscribedProviderIds
  if (ticks.isEmpty() || preferences.showAllServices) {
    return WatchProviderDisplaySplit(visible = sorted, hiddenForNote = emptyList())
  }
  val visible = sorted.filter { ticks.contains(it.providerId) }
  val hidden = sorted.filter { !ticks.contains(it.providerId) }
  return WatchProviderDisplaySplit(visible = visible, hiddenForNote = hidden)
}

fun shouldShowWatchOnRow(providers: List<WatchProviderDto>): Boolean = providers.isNotEmpty()
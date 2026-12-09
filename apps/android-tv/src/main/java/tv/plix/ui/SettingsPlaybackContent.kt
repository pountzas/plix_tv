package tv.plix.ui

import tv.plix.watch.SettingsProviderOption
import tv.plix.watch.WatchOnPreferences
import tv.plix.watch.isPaidSubscriptionProvider
import tv.plix.watch.watchRegionDisplayName

data class SettingsProviderRow(
  val providerId: Int,
  val name: String,
  val isTicked: Boolean,
  val isPaid: Boolean,
)

data class SettingsPlaybackContent(
  val regionCode: String,
  val regionName: String,
  val showAllServices: Boolean,
  val providerRows: List<SettingsProviderRow>,
  val tickedSummary: String,
  val attribution: String,
)

fun settingsTickedSummary(tickedCount: Int): String =
  when (tickedCount) {
    0 -> "None ticked"
    1 -> "1 ticked"
    else -> "$tickedCount ticked"
  }

fun settingsWatchAttribution(): String =
  "This product uses the TMDB API but is not endorsed or certified by TMDB."

fun buildSettingsPlaybackContent(
  prefs: WatchOnPreferences,
  providerOptions: List<SettingsProviderOption>,
): SettingsPlaybackContent {
  val ticked = prefs.subscribedProviderIds
  val rows =
    providerOptions.map { option ->
      SettingsProviderRow(
        providerId = option.providerId,
        name = option.name,
        isTicked = ticked.contains(option.providerId),
        isPaid = isPaidSubscriptionProvider(option.providerId),
      )
    }
  val regionCode = prefs.region.uppercase()
  return SettingsPlaybackContent(
    regionCode = regionCode,
    regionName = watchRegionDisplayName(regionCode) ?: regionCode,
    showAllServices = prefs.showAllServices,
    providerRows = rows,
    tickedSummary = settingsTickedSummary(ticked.size),
    attribution = settingsWatchAttribution(),
  )
}

fun providerRowLabel(row: SettingsProviderRow): String {
  if (!row.isPaid) {
    return row.name
  }
  return "${row.name} · Paid"
}
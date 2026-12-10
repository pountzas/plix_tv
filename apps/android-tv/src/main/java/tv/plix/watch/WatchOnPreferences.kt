package tv.plix.watch

import android.content.Context

data class WatchOnPreferences(
  val region: String = "GR",
  val subscribedProviderIds: Set<Int> = emptySet(),
  val showAllServices: Boolean = false,
)

object WatchOnPreferenceKeys {
  const val PREFS_NAME = "tv.plix.watch_on"
  const val REGION = "watch_region"
  const val SUBSCRIBED_PROVIDER_IDS = "watch_subscribed_provider_ids"
  const val SHOW_ALL_SERVICES = "watch_show_all_services"
}

fun readWatchOnPreferences(context: Context): WatchOnPreferences {
  val prefs =
    context.applicationContext.getSharedPreferences(
      WatchOnPreferenceKeys.PREFS_NAME,
      Context.MODE_PRIVATE,
    )
  if (!prefs.contains(WatchOnPreferenceKeys.REGION) &&
    !prefs.contains(WatchOnPreferenceKeys.SUBSCRIBED_PROVIDER_IDS) &&
    !prefs.contains(WatchOnPreferenceKeys.SHOW_ALL_SERVICES)
  ) {
    return WatchOnPreferences()
  }
  val region = prefs.getString(WatchOnPreferenceKeys.REGION, "GR")?.trim().orEmpty().ifBlank { "GR" }
  val ticked =
    prefs.getStringSet(WatchOnPreferenceKeys.SUBSCRIBED_PROVIDER_IDS, emptySet())
      .orEmpty()
      .mapNotNull { it.toIntOrNull() }
      .toSet()
  val showAll = prefs.getBoolean(WatchOnPreferenceKeys.SHOW_ALL_SERVICES, false)
  return WatchOnPreferences(
    region = region.uppercase(),
    subscribedProviderIds = ticked,
    showAllServices = showAll,
  )
}

fun writeWatchOnPreferences(
  context: Context,
  preferences: WatchOnPreferences,
) {
  val prefs =
    context.applicationContext.getSharedPreferences(
      WatchOnPreferenceKeys.PREFS_NAME,
      Context.MODE_PRIVATE,
    )
  prefs
    .edit()
    .putString(WatchOnPreferenceKeys.REGION, preferences.region.uppercase())
    .putStringSet(
      WatchOnPreferenceKeys.SUBSCRIBED_PROVIDER_IDS,
      preferences.subscribedProviderIds.map { id -> id.toString() }.toSet(),
    )
    .putBoolean(WatchOnPreferenceKeys.SHOW_ALL_SERVICES, preferences.showAllServices)
    .apply()
}
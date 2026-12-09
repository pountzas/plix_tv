package tv.plix.watch

import tv.plix.api.WatchProviderDto

data class SettingsProviderOption(
  val providerId: Int,
  val name: String,
)

private val REGIONAL_TMDB_PROVIDERS: List<SettingsProviderOption> =
  listOf(
    SettingsProviderOption(providerId = 531, name = "Cosmote TV"),
    SettingsProviderOption(providerId = 1904, name = "ERTFLIX"),
  )

fun fallbackSettingsProviderOptions(catalog: WatchProviderCatalog): List<SettingsProviderOption> =
  sortProviderOptions(mergeProviderOptionsById(catalog.knownProviderOptions(), REGIONAL_TMDB_PROVIDERS))

fun mergeSettingsProviderOptions(
  fromServer: List<WatchProviderDto>,
  catalog: WatchProviderCatalog,
): List<SettingsProviderOption> {
  val serverOptions =
    fromServer.map { provider ->
      SettingsProviderOption(providerId = provider.providerId, name = provider.name)
    }
  return sortProviderOptions(
    mergeProviderOptionsById(
      serverOptions,
      catalog.knownProviderOptions(),
      REGIONAL_TMDB_PROVIDERS,
    ),
  )
}

fun isPaidSubscriptionProvider(providerId: Int): Boolean = providerId == COSMOTE_TV_PROVIDER_ID

const val COSMOTE_TV_PROVIDER_ID = 531

fun mergeProviderOptionsById(vararg lists: List<SettingsProviderOption>): List<SettingsProviderOption> {
  val byId = linkedMapOf<Int, SettingsProviderOption>()
  for (list in lists) {
    for (option in list) {
      if (!byId.containsKey(option.providerId)) {
        byId[option.providerId] = option
      }
    }
  }
  return byId.values.toList()
}

fun sortProviderOptions(options: List<SettingsProviderOption>): List<SettingsProviderOption> =
  options.sortedBy { it.name }

fun toggleSubscribedProviderId(
  subscribedProviderIds: Set<Int>,
  providerId: Int,
): Set<Int> {
  if (subscribedProviderIds.contains(providerId)) {
    return subscribedProviderIds.filter { id -> id != providerId }.toSet()
  }
  return (subscribedProviderIds + providerId).toSortedSet()
}
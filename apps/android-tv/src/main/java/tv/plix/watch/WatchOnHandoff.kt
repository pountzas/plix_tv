package tv.plix.watch

import tv.plix.api.WatchProviderDto

fun watchHandoffActionForProvider(
  catalog: WatchProviderCatalog,
  provider: WatchProviderDto,
  titleSearchHint: String,
  isPackageInstalled: (String) -> Boolean,
): WatchHandoffAction {
  val packageName = catalog.entry(provider.providerId)?.packages?.tv.orEmpty()
  val installed = packageName.isNotEmpty() && isPackageInstalled(packageName)
  val handoff =
    resolveWatchHandoff(
      ResolveWatchHandoffInput(
        providerId = provider.providerId,
        platform = WatchPlatform.Tv,
        isPackageInstalled = installed,
        titleSearchHint = titleSearchHint,
      ),
      catalog,
    )
  return toWatchHandoffAction(provider.name, handoff)
}

fun watchTitleSearchHint(
  title: String,
  year: Int? = null,
): String = if (year != null) "$title ($year)" else title